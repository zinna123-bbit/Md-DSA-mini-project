
/* ========================================
   TASKHEAP - PRIORITY QUEUE TODO APP
======================================== */

const STORAGE_KEY = "taskheap_tasks_v1";
const XP_KEY = "taskheap_xp_v1";

let tasks = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let xp = Number(localStorage.getItem(XP_KEY) || 0);
let heapLogs = [];
let currentView = "dashboard";

let timerSeconds = 25 * 60;
let timerInterval = null;
let timerRunning = false;
let focusTaskId = null;

const priorityNames = {
  1: "Critical",
  2: "High",
  3: "Medium",
  4: "Low"
};

const priorityClasses = {
  1: "p1",
  2: "p2",
  3: "p3",
  4: "p4"
};

/* ========================================
   MIN HEAP CLASS
======================================== */

class MinHeap {
  constructor(items = []) {
    this.heap = [...items];
    this.buildHeap();
  }

  compare(a, b) {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }

    // Earlier deadlines win ties
    const dateA = a.deadline ? new Date(a.deadline).getTime() : Infinity;
    const dateB = b.deadline ? new Date(b.deadline).getTime() : Infinity;

    if (dateA !== dateB) {
      return dateA - dateB;
    }

    return a.createdAt - b.createdAt;
  }

  buildHeap() {
    for (let i = Math.floor(this.heap.length / 2) - 1; i >= 0; i--) {
      this.heapifyDown(i);
    }
  }

  insert(task) {
    this.heap.push(task);
    this.heapifyUp(this.heap.length - 1);
  }

  heapifyUp(index) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);

      if (this.compare(this.heap[index], this.heap[parent]) >= 0) {
        break;
      }

      this.swap(index, parent);
      index = parent;
    }
  }

  heapifyDown(index) {
    while (true) {
      let smallest = index;
      const left = 2 * index + 1;
      const right = 2 * index + 2;

      if (
        left < this.heap.length &&
        this.compare(this.heap[left], this.heap[smallest]) < 0
      ) {
        smallest = left;
      }

      if (
        right < this.heap.length &&
        this.compare(this.heap[right], this.heap[smallest]) < 0
      ) {
        smallest = right;
      }

      if (smallest === index) {
        break;
      }

      this.swap(index, smallest);
      index = smallest;
    }
  }

  extractMin() {
    if (this.heap.length === 0) return null;

    const min = this.heap[0];
    const last = this.heap.pop();

    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.heapifyDown(0);
    }

    return min;
  }

  peek() {
    return this.heap[0] || null;
  }

  swap(i, j) {
    [this.heap[i], this.heap[j]] =
      [this.heap[j], this.heap[i]];
  }
}

/* ========================================
   DOM ELEMENTS
======================================== */

const taskModal = document.getElementById("taskModal");
const taskForm = document.getElementById("taskForm");
const taskTitle = document.getElementById("taskTitle");
const taskDescription = document.getElementById("taskDescription");
const taskPriority = document.getElementById("taskPriority");
const taskCategory = document.getElementById("taskCategory");
const taskDeadline = document.getElementById("taskDeadline");
const taskDuration = document.getElementById("taskDuration");
const editTaskId = document.getElementById("editTaskId");

const taskList = document.getElementById("taskList");
const priorityPreview = document.getElementById("priorityPreview");
const completedList = document.getElementById("completedList");
const fullHeap = document.getElementById("fullHeap");
const miniHeap = document.getElementById("miniHeap");

const searchInput = document.getElementById("searchInput");
const filterSelect = document.getElementById("filterSelect");

const toast = document.getElementById("toast");

/* ========================================
   STORAGE
======================================== */

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  localStorage.setItem(XP_KEY, String(xp));
}

function getPendingTasks() {
  return tasks.filter(task => !task.completed);
}

function createHeap() {
  return new MinHeap(getPendingTasks());
}

/* ========================================
   UTILITIES
======================================== */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timeout);

  showToast.timeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}

function formatDate(dateString) {
  if (!dateString) return "No deadline";

  const date = new Date(dateString);

  if (isNaN(date)) return "Invalid deadline";

  return date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function deadlineStatus(task) {
  if (!task.deadline) return "";

  const diff = new Date(task.deadline).getTime() - Date.now();

  if (diff < 0) return "Overdue";

  const hours = Math.floor(diff / (1000 * 60 * 60));

  if (hours < 1) return "Due in less than 1 hour";
  if (hours < 24) return `Due in ${hours} hours`;

  const days = Math.ceil(hours / 24);

  if (days === 1) return "Due tomorrow";

  return `Due in ${days} days`;
}

function getSortedPendingTasks() {
  return createHeap().heap;
}

/* ========================================
   TASK RENDERING
======================================== */

function taskHTML(task) {
  const status = deadlineStatus(task);

  return `
    <div class="task-item ${task.completed ? "completed" : ""}">
      <input
        class="task-checkbox"
        type="checkbox"
        ${task.completed ? "checked" : ""}
        onchange="toggleTask('${task.id}')"
        aria-label="Complete task"
      >

      <div class="task-content">
        <strong>${escapeHTML(task.title)}</strong>
        <small>
          ${escapeHTML(task.category)} ·
          ${escapeHTML(formatDate(task.deadline))}
          ${status ? " · " + escapeHTML(status) : ""}
          · ${escapeHTML(String(task.duration))} min
        </small>
        ${
          task.description
            ? `<small>${escapeHTML(task.description)}</small>`
            : ""
        }
      </div>

      <span class="priority-tag ${priorityClasses[task.priority]}">
        ${priorityNames[task.priority]}
      </span>

      <div class="task-actions">
        <button
          class="icon-btn"
          onclick="editTask('${task.id}')"
          title="Edit task"
        >✎</button>

        <button
          class="icon-btn"
          onclick="deleteTask('${task.id}')"
          title="Delete task"
        >✕</button>
      </div>
    </div>
  `;
}

function renderTaskList() {
  const query = searchInput.value.toLowerCase().trim();
  const filter = filterSelect.value;

  let filtered = tasks.filter(task => {
    const matchesSearch =
      task.title.toLowerCase().includes(query) ||
      task.category.toLowerCase().includes(query) ||
      (task.description || "").toLowerCase().includes(query);

    const matchesFilter =
      filter === "all" ||
      (filter === "pending" && !task.completed) ||
      (filter === "completed" && task.completed);

    return matchesSearch && matchesFilter;
  });

  // Pending tasks ordered through the Heap
  const pending = createHeap().heap;

  const pendingIds = new Set(pending.map(task => task.id));

  filtered.sort((a, b) => {
    if (!a.completed && !b.completed) {
      return pending.indexOf(a) - pending.indexOf(b);
    }

    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }

    return (b.completedAt || 0) - (a.completedAt || 0);
  });

  if (filtered.length === 0) {
    taskList.innerHTML = `
      <div class="empty-state">
        <strong>No tasks found</strong>
        <span>Add a task or change your filter.</span>
      </div>
    `;
    return;
  }

  taskList.innerHTML = filtered.map(taskHTML).join("");
}

function renderPreview() {
  const pending = getSortedPendingTasks().slice(0, 5);

  if (pending.length === 0) {
    priorityPreview.innerHTML = `
      <div class="empty-state">
        <strong>No pending tasks</strong>
        <span>Add a task to get started.</span>
      </div>
    `;
    return;
  }

  priorityPreview.innerHTML = pending.map(taskHTML).join("");
}

function renderCompleted() {
  const completed = tasks
    .filter(task => task.completed)
    .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

  if (completed.length === 0) {
    completedList.innerHTML = `
      <div class="empty-state">
        <strong>No completed tasks yet</strong>
        <span>Finish a task to see it here.</span>
      </div>
    `;
    return;
  }

  completedList.innerHTML = completed.map(taskHTML).join("");
}

/* ========================================
   HEAP TREE VISUALIZATION
======================================== */

function renderHeapTree(container, heapArray) {
  if (heapArray.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>Heap is empty</strong>
        <span>Add pending tasks to visualize the Heap.</span>
      </div>
    `;
    return;
  }

  let levels = [];
  let index = 0;
  let levelSize = 1;

  while (index < heapArray.length) {
    levels.push(heapArray.slice(index, index + levelSize));
    index += levelSize;
    levelSize *= 2;
  }

  let html = `<div class="heap-tree">`;

  levels.forEach(level => {
    html += `<div class="heap-level">`;

    level.forEach(task => {
      html += `
        <div class="heap-node ${priorityClasses[task.priority]}">
          <strong>${escapeHTML(task.title)}</strong>
          <small>
            ${priorityNames[task.priority]} (${task.priority})
          </small>
        </div>
      `;
    });

    html += `</div>`;
  });

  html += `</div>`;

  container.innerHTML = html;
}

function renderHeap() {
  const heap = createHeap().heap;

  renderHeapTree(fullHeap, heap);
  renderHeapTree(miniHeap, heap.slice(0, 7));
}

function addHeapLog(message) {
  heapLogs.unshift({
    message,
    time: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })
  });

  heapLogs = heapLogs.slice(0, 15);

  document.getElementById("heapLog").innerHTML =
    heapLogs.length
      ? heapLogs.map(log => `
        <div class="log-entry">
          <strong>${escapeHTML(log.time)}</strong> —
          ${escapeHTML(log.message)}
        </div>
      `).join("")
      : `<div class="empty-state">No operations yet.</div>`;
}

/* ========================================
   DASHBOARD
======================================== */

function renderDashboard() {
  const total = tasks.length;
  const completed = tasks.filter(task => task.completed).length;
  const pending = total - completed;

  document.getElementById("totalCount").textContent = total;
  document.getElementById("pendingCount").textContent = pending;
  document.getElementById("completedCount").textContent = completed;
  document.getElementById("xpCount").textContent = xp;

  document.getElementById("progressText").textContent =
    `${completed} of ${total} tasks`;

  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  document.getElementById("progressPercent").textContent = percent + "%";

  document.getElementById("progressCircle").style.background =
    `conic-gradient(var(--primary) ${percent * 3.6}deg, #ebeaf5 0deg)`;

  renderPreview();
}

function renderAnalytics() {
  const total = tasks.length;
  const completed = tasks.filter(task => task.completed).length;
  const rate = total ? Math.round(completed / total * 100) : 0;

  document.getElementById("analyticsTotal").textContent = total;
  document.getElementById("analyticsCompleted").textContent = completed;
  document.getElementById("analyticsRate").textContent = rate + "%";
  document.getElementById("analyticsXP").textContent = xp;

  const pending = getPendingTasks();

  const breakdown = [1, 2, 3, 4].map(priority => {
    const count = pending.filter(task => task.priority === priority).length;

    return `
      <div class="task-item">
        <div class="task-content">
          <strong>${priorityNames[priority]}</strong>
          <small>Priority ${priority}</small>
        </div>
        <span class="priority-tag ${priorityClasses[priority]}">
          ${count} tasks
        </span>
      </div>
    `;
  }).join("");

  document.getElementById("priorityBreakdown").innerHTML = breakdown;
}

function renderAll() {
  saveData();
  renderDashboard();
  renderTaskList();
  renderHeap();
  renderCompleted();
  renderAnalytics();
  renderFocus();
}

/* ========================================
   ADD / EDIT TASK
======================================== */

function openModal(task = null) {
  taskModal.classList.remove("hidden");

  if (task) {
    document.getElementById("modalTitle").textContent = "Edit Task";

    editTaskId.value = task.id;
    taskTitle.value = task.title;
    taskDescription.value = task.description || "";
    taskPriority.value = task.priority;
    taskCategory.value = task.category;
    taskDeadline.value = task.deadline || "";
    taskDuration.value = task.duration || 30;
  } else {
    document.getElementById("modalTitle").textContent = "Create Task";
    taskForm.reset();
    editTaskId.value = "";
    taskPriority.value = "3";
    taskDuration.value = "30";
  }
}

function closeModal() {
  taskModal.classList.add("hidden");
}

taskForm.addEventListener("submit", event => {
  event.preventDefault();

  const title = taskTitle.value.trim();

  if (!title) {
    showToast("Please enter a task title.");
    return;
  }

  const id = editTaskId.value;

  if (id) {
    const task = tasks.find(task => task.id === id);

    if (task) {
      task.title = title;
      task.description = taskDescription.value.trim();
      task.priority = Number(taskPriority.value);
      task.category = taskCategory.value;
      task.deadline = taskDeadline.value;
      task.duration = Number(taskDuration.value) || 30;

      addHeapLog(`Updated task: ${title}`);
      showToast("Task updated!");
    }
  } else {
    const newTask = {
      id: crypto.randomUUID(),
      title,
      description: taskDescription.value.trim(),
      priority: Number(taskPriority.value),
      category: taskCategory.value,
      deadline: taskDeadline.value,
      duration: Number(taskDuration.value) || 30,
      completed: false,
      createdAt: Date.now()
    };

    tasks.push(newTask);

    addHeapLog(`Inserted task: ${title} into the Priority Queue`);
    showToast("Task added successfully!");
  }

  closeModal();
  renderAll();
});

function editTask(id) {
  const task = tasks.find(task => task.id === id);

  if (!task) return;

  openModal(task);
}

function deleteTask(id) {
  const task = tasks.find(task => task.id === id);

  if (!task) return;

  if (!confirm(`Delete "${task.title}"?`)) return;

  tasks = tasks.filter(task => task.id !== id);

  addHeapLog(`Deleted task: ${task.title}`);

  renderAll();
  showToast("Task deleted.");
}

/* ========================================
   COMPLETE TASK
======================================== */

function toggleTask(id) {
  const task = tasks.find(task => task.id === id);

  if (!task) return;

  task.completed = !task.completed;

  if (task.completed) {
    task.completedAt = Date.now();
    xp += 20;

    addHeapLog(`Completed task: ${task.title} (+20 XP)`);
    showToast("Task completed! +20 XP 🎉");
  } else {
    task.completedAt = null;
    xp = Math.max(0, xp - 20);

    addHeapLog(`Reopened task: ${task.title}`);
    showToast("Task reopened.");
  }

  renderAll();
}

/* ========================================
   GET NEXT TASK
======================================== */

function getNextTask() {
  const heap = createHeap();

  const next = heap.extractMin();

  if (!next) {
    showToast("No pending tasks!");
    return;
  }

  focusTaskId = next.id;

  document.getElementById("focusTask").textContent =
    next.title;

  addHeapLog(`Heap extracted minimum: ${next.title}`);

  showToast(`Next task: ${next.title}`);

  renderFocus();
}

/* ========================================
   FOCUS MODE
======================================== */

function renderFocus() {
  const heap = createHeap().heap;

  const next = heap[0];

  document.getElementById("focusNext").textContent =
    next ? next.title : "No pending tasks";

  const selected = tasks.find(task => task.id === focusTaskId);

  document.getElementById("focusTask").textContent =
    selected
      ? selected.title
      : "Select your next priority task.";
}

function selectFocusTask() {
  const heap = createHeap();

  const next = heap.peek();

  if (!next) {
    showToast("Add some tasks first!");
    return;
  }

  focusTaskId = next.id;

  document.getElementById("focusTask").textContent = next.title;

  showToast("Focus task selected!");
}

/* ========================================
   POMODORO TIMER
======================================== */

function updateTimerDisplay() {
  const minutes = Math.floor(timerSeconds / 60);
  const seconds = timerSeconds % 60;

  document.getElementById("timerDisplay").textContent =
    `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function startTimer() {
  if (timerRunning) return;

  timerRunning = true;

  document.getElementById("startTimerBtn").textContent = "⏸ Pause";

  timerInterval = setInterval(() => {
    if (timerSeconds > 0) {
      timerSeconds--;
      updateTimerDisplay();
    } else {
      clearInterval(timerInterval);
      timerRunning = false;

      document.getElementById("startTimerBtn").textContent = "▶ Start";

      showToast("Focus session complete! 🎉");
    }
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerRunning = false;

  document.getElementById("startTimerBtn").textContent = "▶ Start";
}

function resetTimer() {
  pauseTimer();
  timerSeconds = 25 * 60;
  updateTimerDisplay();
}

/* ========================================
   NAVIGATION
======================================== */

function switchView(view) {
  currentView = view;

  document.querySelectorAll(".view").forEach(section => {
    section.classList.add("hidden");
  });

  const selected = document.getElementById(view + "View");

  if (selected) {
    selected.classList.remove("hidden");
  }

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.view === view
    );
  });

  const titles = {
    dashboard: "Dashboard",
    tasks: "My Tasks",
    heap: "Priority Queue",
    completed: "Completed Tasks",
    focus: "Focus Mode",
    analytics: "Analytics"
  };

  document.getElementById("pageTitle").textContent =
    titles[view] || "TaskHeap";
}

/* ========================================
   EVENT LISTENERS
======================================== */

document.getElementById("openTaskBtn").addEventListener("click", () => {
  openModal();
});

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
document.getElementById("cancelModalBtn").addEventListener("click", closeModal);

taskModal.addEventListener("click", event => {
  if (event.target === taskModal) closeModal();
});

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => {
    switchView(button.dataset.view);
  });
});

document.querySelectorAll("[data-jump]").forEach(button => {
  button.addEventListener("click", () => {
    switchView(button.dataset.jump);
  });
});

searchInput.addEventListener("input", renderTaskList);
filterSelect.addEventListener("change", renderTaskList);

document.getElementById("getNextBtn").addEventListener("click", getNextTask);

document.getElementById("rebuildHeapBtn").addEventListener("click", () => {
  renderHeap();
  addHeapLog("Heap rebuilt from pending tasks.");
  showToast("Heap rebuilt successfully.");
});

document.getElementById("clearCompletedBtn").addEventListener("click", () => {
  const completed = tasks.filter(task => task.completed);

  if (completed.length === 0) {
    showToast("No completed tasks to clear.");
    return;
  }

  if (!confirm("Clear all completed tasks?")) return;

  tasks = tasks.filter(task => !task.completed);

  addHeapLog("Cleared completed task history.");
  renderAll();
  showToast("Completed tasks cleared.");
});

document.getElementById("focusSelectBtn").addEventListener("click", selectFocusTask);

document.getElementById("startTimerBtn").addEventListener("click", () => {
  if (timerRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
});

document.getElementById("resetTimerBtn").addEventListener("click", resetTimer);

/* ========================================
   INITIALIZATION
======================================== */

document.getElementById("todayDate").textContent =
  new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });

addHeapLog("TaskHeap system initialized.");

updateTimerDisplay();
renderAll();
switchView("dashboard");
