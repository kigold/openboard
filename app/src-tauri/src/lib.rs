use std::sync::Arc;

use openboard_core::{ProjectStore, TaskItem, TaskStatus};
use serde::{Deserialize, Serialize};
use tauri::{Manager, State, command};

struct AppState {
    store: Arc<ProjectStore>,
    store_path: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ProjectInfo {
    key: String,
    name: String,
    icon: String,
    color: String,
    open_tasks: u32,
    done_tasks: u32,
    lanes: Vec<LaneInfo>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LaneInfo {
    id: String,
    name: String,
    status: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateTaskInput {
    id: String,
    title: Option<String>,
    notes: Option<String>,
    status: Option<String>,
    priority: Option<String>,
    due_date: Option<Option<String>>,
    kind: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MoveTaskInput {
    id: String,
    lane_id: String,
    index: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateTaskInput {
    project: String,
    title: String,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().build())
        .setup(|app| {
            let store_path = dirs::config_dir()
                .map(|dir| dir.join("OpenBoard/OpenBoard.sqlite"))
                .unwrap_or_else(|| std::path::PathBuf::from("OpenBoard.sqlite"))
                .to_string_lossy()
                .to_string();

            let store = ProjectStore::open(store_path.clone())
                .map_err(|e| format!("Failed to open store: {e}"))?;

            app.manage(AppState {
                store,
                store_path,
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_projects,
            list_lanes,
            list_tasks,
            create_project,
            create_task,
            update_task,
            move_task,
            get_task_history,
            archive_task,
            restore_task,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}

#[command]
fn list_projects(state: State<'_, AppState>) -> Result<Vec<ProjectInfo>, String> {
    let store = &state.store;
    let projects = store.projects(false).map_err(|e| e.to_string())?;

    let mut result = Vec::new();
    for project in projects {
        let lanes = store.lanes(project.id.clone()).map_err(|e| e.to_string())?;
        let tasks = store.tasks(project.id.clone()).map_err(|e| e.to_string())?;
        let open = tasks.iter().filter(|t| t.status != TaskStatus::Done).count() as u32;
        let done = (tasks.len() as u32).saturating_sub(open);

        let lane_infos = lanes
            .iter()
            .map(|l| LaneInfo {
                id: l.id.clone(),
                name: l.name.clone(),
                status: l.status.as_str().to_string(),
            })
            .collect();

        result.push(ProjectInfo {
            key: project.key,
            name: project.name,
            icon: project.icon,
            color: project.color,
            open_tasks: open,
            done_tasks: done,
            lanes: lane_infos,
        });
    }

    Ok(result)
}

#[command]
fn list_lanes(state: State<'_, AppState>, project: String) -> Result<Vec<LaneInfo>, String> {
    let store = &state.store;
    let project_id = find_project_id(store, &project).map_err(|e| e.to_string())?;
    let lanes = store.lanes(project_id).map_err(|e| e.to_string())?;

    Ok(lanes
        .into_iter()
        .map(|l| LaneInfo {
            id: l.id.clone(),
            name: l.name.clone(),
            status: l.status.as_str().to_string(),
        })
        .collect())
}

#[command]
fn list_tasks(state: State<'_, AppState>, project: String) -> Result<Vec<TaskItem>, String> {
    let store = &state.store;
    let project_id = find_project_id(store, &project).map_err(|e| e.to_string())?;
    store.tasks(project_id).map_err(|e| e.to_string())
}

#[command]
fn create_project(state: State<'_, AppState>, name: String) -> Result<ProjectInfo, String> {
    let store = &state.store;
    let project = store.create_project(name).map_err(|e| e.to_string())?;
    let lanes = store.lanes(project.id.clone()).map_err(|e| e.to_string())?;
    let tasks = store.tasks(project.id.clone()).map_err(|e| e.to_string())?;

    let lane_infos = lanes
        .into_iter()
        .map(|l| LaneInfo {
            id: l.id.clone(),
            name: l.name.clone(),
            status: l.status.as_str().to_string(),
        })
        .collect();

    Ok(ProjectInfo {
        key: project.key,
        name: project.name,
        icon: project.icon,
        color: project.color,
        open_tasks: tasks.iter().filter(|t| t.status != TaskStatus::Done).count() as u32,
        done_tasks: 0,
        lanes: lane_infos,
    })
}

#[command]
fn create_task(state: State<'_, AppState>, input: CreateTaskInput) -> Result<TaskItem, String> {
    let store = &state.store;
    let project_id = find_project_id(store, &input.project).map_err(|e| e.to_string())?;
    let lanes = store.lanes(project_id.clone()).map_err(|e| e.to_string())?;
    let todo_lane = lanes
        .iter()
        .find(|l| l.status == TaskStatus::Todo)
        .or_else(|| lanes.first())
        .ok_or("No lanes available")?;

    store.create_task(todo_lane.id.clone(), input.title, true).map_err(|e| e.to_string())
}

#[command]
fn update_task(state: State<'_, AppState>, input: UpdateTaskInput) -> Result<TaskItem, String> {
    let store = &state.store;

    // Find the task across all projects
    let all_projects = store.projects(false).map_err(|e| e.to_string())?;
    let mut found_task = None;
    for project in &all_projects {
        if let Ok(tasks) = store.tasks(project.id.clone()) {
            if let Some(t) = tasks.into_iter().find(|t| t.id == input.id) {
                found_task = Some(t);
                break;
            }
        }
    }

    let mut task = found_task.ok_or_else(|| format!("Task {} not found", input.id))?;

    if let Some(title) = input.title {
        task.title = title;
    }
    if let Some(notes) = input.notes {
        task.notes = notes;
    }
    if let Some(priority) = input.priority {
        task.priority = parse_priority(&priority)?;
    }
    if let Some(due) = input.due_date {
        task.due_date = due;
    }
    if let Some(kind) = input.kind {
        task.kind = parse_kind(&kind)?;
    }

    store.update_task(task).map_err(|e| e.to_string())
}

#[command]
fn move_task(state: State<'_, AppState>, input: MoveTaskInput) -> Result<TaskItem, String> {
    let store = &state.store;
    store.move_task(input.id, input.lane_id, input.index).map_err(|e| e.to_string())
}

#[command]
fn get_task_history(state: State<'_, AppState>, task_id: String) -> Result<Vec<openboard_core::TaskChange>, String> {
    let store = &state.store;
    store.task_history(task_id).map_err(|e| e.to_string())
}

#[command]
fn archive_task(state: State<'_, AppState>, id: String) -> Result<TaskItem, String> {
    let store = &state.store;
    store.archive_task(id).map_err(|e| e.to_string())
}

#[command]
fn restore_task(state: State<'_, AppState>, id: String) -> Result<TaskItem, String> {
    let store = &state.store;
    store.restore_task(id).map_err(|e| e.to_string())
}

fn find_project_id(store: &ProjectStore, project: &str) -> Result<String, openboard_core::CoreError> {
    let projects = store.projects(false)?;
    projects
        .iter()
        .find(|p| p.key.eq_ignore_ascii_case(project) || p.name.eq_ignore_ascii_case(project))
        .map(|p| p.id.clone())
        .ok_or_else(|| openboard_core::CoreError::InvalidInput {
            message: format!("Project '{}' not found", project),
        })
}

fn parse_priority(text: &str) -> Result<openboard_core::Priority, String> {
    openboard_core::Priority::parse(text)
        .ok_or_else(|| format!("Invalid priority: {}", text))
}

fn parse_kind(text: &str) -> Result<openboard_core::TaskKind, String> {
    openboard_core::TaskKind::parse(text)
        .ok_or_else(|| format!("Invalid type: {}", text))
}
