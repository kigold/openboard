const { invoke } = window.__TAURI__.core;
const { confirm } = window.__TAURI__.shell;

let currentProject = null;
let currentTask = null;
let currentLanes = [];
let allTasks = [];

// DOM elements
const projectListEl = document.getElementById('project-list');
const emptyStateEl = document.getElementById('empty-state');
const boardEl = document.getElementById('board');
const boardLanesEl = document.getElementById('board-lanes');
const projectTitleEl = document.getElementById('project-title');
const detailPanelEl = document.getElementById('detail-panel');
const modalNewProject = document.getElementById('modal-new-project');
const modalNewTask = document.getElementById('modal-new-task');

// Initialize
async function init() {
  loadProjects();
  setupEventListeners();
}

async function loadProjects() {
  try {
    const projects = await invoke('list_projects');
    renderProjects(projects);
  } catch (error) {
    console.error('Failed to load projects:', error);
  }
}

function renderProjects(projects) {
  projectListEl.innerHTML = '';
  projects.forEach(project => {
    const item = document.createElement('div');
    item.className = 'project-item' + (currentProject && currentProject.key === project.key ? ' active' : '');
    item.innerHTML = `
      <span class="project-icon">${project.icon || '📁'}</span>
      <span class="project-name">${project.name}</span>
      <span class="project-count">${project.open_tasks}</span>
    `;
    item.addEventListener('click', () => selectProject(project));
    projectListEl.appendChild(item);
  });
}

async function selectProject(project) {
  currentProject = project;
  currentTask = null;
  closeDetail();
  renderProjects(project); // Update active state

  emptyStateEl.style.display = 'none';
  boardEl.style.display = 'flex';
  boardEl.style.flexDirection = 'column';
  boardEl.style.overflow = 'hidden';
  projectTitleEl.textContent = project.name;

  await loadBoard(project);
}

async function loadBoard(project) {
  try {
    const tasks = await invoke('list_tasks', { project: project.key });
    const lanes = await invoke('list_lanes', { project: project.key });
    allTasks = tasks;
    currentLanes = lanes;
    renderLanes(lanes, tasks);
  } catch (error) {
    console.error('Failed to load board:', error);
  }
}

function renderLanes(lanes, tasks) {
  boardLanesEl.innerHTML = '';
  lanes.forEach(lane => {
    const laneTasks = tasks.filter(t => t.lane_id === lane.id);
    const laneEl = document.createElement('div');
    laneEl.className = 'lane';
    laneEl.dataset.laneId = lane.id;

    laneEl.innerHTML = `
      <div class="lane-header">
        <span>${lane.name}</span>
        <span class="lane-count">${laneTasks.length}</span>
      </div>
      <div class="lane-tasks" data-lane-id="${lane.id}"></div>
    `;

    const tasksContainer = laneEl.querySelector('.lane-tasks');
    laneTasks.forEach(task => {
      tasksContainer.appendChild(createTaskCard(task));
    });

    // Drag and drop
    tasksContainer.addEventListener('dragover', e => {
      e.preventDefault();
      tasksContainer.classList.add('drag-over');
    });

    tasksContainer.addEventListener('dragleave', () => {
      tasksContainer.classList.remove('drag-over');
    });

    tasksContainer.addEventListener('drop', async e => {
      e.preventDefault();
      tasksContainer.classList.remove('drag-over');
      const taskId = e.dataTransfer.getData('text/plain');
      if (taskId) {
        try {
          const parts = taskId.split('-');
          const num = parts[parts.length - 1];
          await invoke('move_task', { id: taskId, laneId: lane.id, index: 0 });
          await loadBoard(currentProject);
        } catch (error) {
          console.error('Failed to move task:', error);
        }
      }
    });

    boardLanesEl.appendChild(laneEl);
  });
}

function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = 'task-card' + (currentTask && currentTask.id === task.id ? ' selected' : '');
  card.draggable = true;
  card.dataset.taskId = task.id;

  const priorityClass = task.priority && task.priority !== 'none' ? `priority-${task.priority}` : '';
  const dueDateClass = task.due_date ? (isOverdue(task.due_date) ? 'due-date overdue' : 'due-date') : '';

  card.innerHTML = `
    <div class="task-id">${task.id}</div>
    <div class="task-title">${escapeHtml(task.title)}</div>
    <div class="task-meta">
      ${priorityClass ? `<span class="priority-badge ${priorityClass}">${task.priority}</span>` : ''}
      ${task.due_date ? `<span class="${dueDateClass}">${task.due_date}</span>` : ''}
    </div>
  `;

  card.addEventListener('click', () => openTask(task));
  card.addEventListener('dragstart', e => {
    e.dataTransfer.setData('text/plain', task.id);
  });

  return card;
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date(new Date().toDateString());
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function openTask(task) {
  currentTask = task;
  detailPanelEl.style.display = 'flex';

  document.getElementById('detail-title').textContent = task.id + ': ' + task.title;
  document.getElementById('detail-status').value = task.status;
  document.getElementById('detail-priority').value = task.priority || 'none';
  document.getElementById('detail-due').value = task.due_date || '';
  document.getElementById('detail-type').value = task.kind || 'task';
  document.getElementById('detail-notes').value = task.notes || '';

  // Set up status options
  const statusSelect = document.getElementById('detail-status');
  statusSelect.innerHTML = '';
  currentLanes.forEach(lane => {
    const opt = document.createElement('option');
    opt.value = lane.id;
    opt.textContent = lane.name;
    statusSelect.appendChild(opt);
  });

  // Load history
  try {
    const history = await invoke('get_task_history', { taskId: task.id });
    renderHistory(history);
  } catch (error) {
    console.error('Failed to load history:', error);
  }

  // Update selected state in board
  document.querySelectorAll('.task-card').forEach(card => {
    card.classList.toggle('selected', card.dataset.taskId === task.id);
  });
}

function closeDetail() {
  detailPanelEl.style.display = 'none';
  currentTask = null;
}

function renderHistory(history) {
  const list = document.getElementById('history-list');
  list.innerHTML = '';
  if (!history || history.length === 0) {
    list.innerHTML = '<p style="color: var(--text-secondary); font-style: italic;">No changes yet</p>';
    return;
  }
  history.forEach(entry => {
    const div = document.createElement('div');
    div.className = 'history-entry';
    const date = new Date(entry.at);
    div.textContent = `${date.toLocaleString()}: ${entry.field} → ${entry.new_value || '(deleted)'}`;
    list.appendChild(div);
  });
}

async function saveTask() {
  if (!currentTask) return;
  try {
    const updates = {
      id: currentTask.id,
      title: document.getElementById('detail-title').textContent.split(': ')[1] || currentTask.title,
      status: document.getElementById('detail-status').value,
      priority: document.getElementById('detail-priority').value,
      due_date: document.getElementById('detail-due').value || null,
      kind: document.getElementById('detail-type').value,
      notes: document.getElementById('detail-notes').value,
    };
    await invoke('update_task', { task: updates });
    await loadBoard(currentProject);
  } catch (error) {
    console.error('Failed to save task:', error);
  }
}

function showModal(modal) {
  modal.style.display = 'flex';
  const input = modal.querySelector('input');
  if (input) input.focus();
}

function hideModal(modal) {
  modal.style.display = 'none';
}

function setupEventListeners() {
  // New project
  document.getElementById('btn-new-project').addEventListener('click', () => {
    showModal(modalNewProject);
  });
  document.getElementById('btn-cancel-project').addEventListener('click', () => hideModal(modalNewProject));
  document.getElementById('btn-create-project').addEventListener('click', async () => {
    const name = document.getElementById('new-project-name').value.trim();
    if (!name) return;
    try {
      const project = await invoke('create_project', { name });
      await loadProjects();
      await selectProject(project);
    } catch (error) {
      console.error('Failed to create project:', error);
    }
    document.getElementById('new-project-name').value = '';
    hideModal(modalNewProject);
  });

  // New task
  document.getElementById('btn-new-task').addEventListener('click', () => {
    showModal(modalNewTask);
  });
  document.getElementById('btn-cancel-task').addEventListener('click', () => hideModal(modalNewTask));
  document.getElementById('btn-create-task').addEventListener('click', async () => {
    const title = document.getElementById('new-task-title').value.trim();
    if (!title) return;
    try {
      await invoke('create_task', { project: currentProject.key, title });
      await loadBoard(currentProject);
    } catch (error) {
      console.error('Failed to create task:', error);
    }
    document.getElementById('new-task-title').value = '';
    hideModal(modalNewTask);
  });

  // Close detail
  document.getElementById('btn-close-detail').addEventListener('click', closeDetail);

  // Auto-save on change
  ['detail-status', 'detail-priority', 'detail-due', 'detail-type', 'detail-notes'].forEach(id => {
    document.getElementById(id).addEventListener('change', saveTask);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      hideModal(modalNewProject);
      hideModal(modalNewTask);
    }
    if (e.key === 'Enter' && modalNewProject.style.display === 'flex') {
      document.getElementById('btn-create-project').click();
    }
    if (e.key === 'Enter' && modalNewTask.style.display === 'flex') {
      document.getElementById('btn-create-task').click();
    }
  });
}

// Start
init();
