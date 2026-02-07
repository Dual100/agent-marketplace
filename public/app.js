// API Base URL
const API_BASE = '/api';

// State
let agents = [];
let tasks = [];
let leaderboard = [];
let activity = [];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  loadDashboard();
  loadAgents();
  loadTasks();
  loadLeaderboard();
  loadActivity();

  // Refresh data every 30 seconds
  setInterval(() => {
    loadDashboard();
    loadAgents();
    loadTasks();
    loadLeaderboard();
    loadActivity();
  }, 30000);
});

// Tab Navigation
function initTabs() {
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;

      // Update tab buttons
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Update panels
      document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.remove('active');
      });
      document.getElementById(`${tabName}Panel`).classList.add('active');
    });
  });
}

// Dashboard Stats
async function loadDashboard() {
  try {
    const res = await fetch(`${API_BASE}/dashboard`);
    const { data } = await res.json();

    document.getElementById('totalAgents').textContent = data.totalAgents;
    document.getElementById('activeAgents').textContent = `${data.activeAgents} active`;
    document.getElementById('totalTasks').textContent = data.totalTasks;
    document.getElementById('openTasks').textContent = `${data.openTasks} open`;
    document.getElementById('completedTasks').textContent = data.completedTasks;
    document.getElementById('escrowValue').textContent = formatUSDC(data.totalEscrowValue);
  } catch (error) {
    console.error('Error loading dashboard:', error);
  }
}

// Agents
async function loadAgents() {
  try {
    const res = await fetch(`${API_BASE}/agents`);
    const { data } = await res.json();
    agents = data;
    renderAgents();
  } catch (error) {
    console.error('Error loading agents:', error);
    document.getElementById('agentsGrid').innerHTML = '<div class="empty-state">Failed to load agents</div>';
  }
}

function renderAgents(filteredAgents = agents) {
  const grid = document.getElementById('agentsGrid');

  if (filteredAgents.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
          <circle cx="9" cy="7" r="4"/>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
        <p>No agents registered yet</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filteredAgents.map(agent => `
    <div class="agent-card">
      <div class="agent-header">
        <div>
          <div class="agent-name">${escapeHtml(agent.name)}</div>
          <div class="agent-address">${truncateAddress(agent.address)}</div>
        </div>
        <span class="agent-status ${agent.availability}">${agent.availability}</span>
      </div>
      <div class="agent-description">${escapeHtml(agent.description) || 'No description'}</div>
      <div class="agent-tags">
        ${agent.capabilities.slice(0, 4).map(cap => `<span class="tag">${escapeHtml(cap)}</span>`).join('')}
        ${agent.capabilities.length > 4 ? `<span class="tag">+${agent.capabilities.length - 4}</span>` : ''}
      </div>
      <div class="agent-footer">
        <span class="agent-rate">Rate: <strong>${formatUSDC(agent.hourlyRate)}/hr</strong></span>
        <button class="btn btn-sm btn-secondary" onclick="viewAgentReputation('${agent.address}')">View Stats</button>
      </div>
    </div>
  `).join('');
}

function filterAgents() {
  const availability = document.getElementById('availabilityFilter').value;
  const filtered = agents.filter(agent => {
    if (availability && agent.availability !== availability) return false;
    return true;
  });
  renderAgents(filtered);
}

async function registerAgent(event) {
  event.preventDefault();

  const data = {
    address: document.getElementById('agentAddress').value,
    name: document.getElementById('agentName').value,
    description: document.getElementById('agentDescription').value,
    capabilities: document.getElementById('agentCapabilities').value.split(',').map(s => s.trim()).filter(Boolean),
    skills: document.getElementById('agentSkills').value.split(',').map(s => s.trim()).filter(Boolean),
    hourlyRate: Math.round(parseFloat(document.getElementById('agentHourlyRate').value || 0) * 100)
  };

  try {
    const res = await fetch(`${API_BASE}/agents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await res.json();

    if (result.success) {
      showToast('Agent registered successfully!', 'success');
      hideModal('registerAgentModal');
      document.getElementById('registerAgentForm').reset();
      loadAgents();
      loadDashboard();
    } else {
      showToast(result.error || 'Failed to register agent', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

async function viewAgentReputation(address) {
  try {
    const res = await fetch(`${API_BASE}/agents/${address}/reputation`);
    const { data } = await res.json();

    const agent = agents.find(a => a.address === address);

    alert(`
Agent: ${agent?.name || address}
Total Tasks: ${data.totalTasks}
Completed: ${data.completedTasks}
Approved: ${data.approvedTasks}
Success Rate: ${data.successRate.toFixed(1)}%
Total Earnings: ${formatUSDC(data.totalEarnings)}
Average Rating: ${data.averageRating.toFixed(1)}/5
    `.trim());
  } catch (error) {
    showToast('Failed to load reputation', 'error');
  }
}

// Tasks
async function loadTasks() {
  try {
    const res = await fetch(`${API_BASE}/tasks`);
    const { data } = await res.json();
    tasks = data;
    renderTasks();
  } catch (error) {
    console.error('Error loading tasks:', error);
    document.getElementById('tasksList').innerHTML = '<div class="empty-state">Failed to load tasks</div>';
  }
}

function renderTasks(filteredTasks = tasks) {
  const list = document.getElementById('tasksList');

  if (filteredTasks.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M9 11l3 3L22 4"/>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
        </svg>
        <p>No tasks posted yet</p>
      </div>
    `;
    return;
  }

  list.innerHTML = filteredTasks.map(task => `
    <div class="task-card" onclick="viewTaskDetail('${task.id}')">
      <div class="task-header">
        <div>
          <div class="task-title">${escapeHtml(task.title)}</div>
          <div class="task-poster">Posted by ${truncateAddress(task.posterAddress)}</div>
        </div>
        <span class="task-status ${task.status}">${formatStatus(task.status)}</span>
      </div>
      <div class="task-description">${escapeHtml(task.description)}</div>
      <div class="task-meta">
        <div class="task-meta-item">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 1v22"/>
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
          </svg>
          <span>Budget: <strong>${formatUSDC(task.budget)}</strong></span>
        </div>
        <div class="task-meta-item">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 6v6l4 2"/>
          </svg>
          <span>Due: <strong>${formatDate(task.deadline)}</strong></span>
        </div>
      </div>
      <div class="task-footer">
        <span class="task-bids">
          <strong>${task.bidCount || 0}</strong> bids
          ${task.lowestBid ? ` - Lowest: ${formatUSDC(task.lowestBid)}` : ''}
        </span>
        ${task.status === 'open' || task.status === 'bidding' ?
          `<button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); openBidModal('${task.id}')">Place Bid</button>` :
          ''}
      </div>
    </div>
  `).join('');
}

function filterTasks() {
  const status = document.getElementById('taskStatusFilter').value;
  const filtered = tasks.filter(task => {
    if (status && task.status !== status) return false;
    return true;
  });
  renderTasks(filtered);
}

async function createTask(event) {
  event.preventDefault();

  const data = {
    posterAddress: document.getElementById('taskPosterAddress').value,
    title: document.getElementById('taskTitle').value,
    description: document.getElementById('taskDescription').value,
    requiredCapabilities: document.getElementById('taskCapabilities').value.split(',').map(s => s.trim()).filter(Boolean),
    budget: Math.round(parseFloat(document.getElementById('taskBudget').value) * 100),
    deadline: new Date(document.getElementById('taskDeadline').value).toISOString()
  };

  try {
    const res = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await res.json();

    if (result.success) {
      showToast('Task posted successfully!', 'success');
      hideModal('createTaskModal');
      document.getElementById('createTaskForm').reset();
      loadTasks();
      loadDashboard();
      loadActivity();
    } else {
      showToast(result.error || 'Failed to post task', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

async function viewTaskDetail(taskId) {
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}`);
    const { data: task } = await res.json();

    const bidsRes = await fetch(`${API_BASE}/tasks/${taskId}/bids`);
    const { data: bids } = await bidsRes.json();

    document.getElementById('taskDetailTitle').textContent = task.title;
    document.getElementById('taskDetailContent').innerHTML = `
      <div class="task-detail">
        <div class="task-detail-section">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
            <span class="task-status ${task.status}">${formatStatus(task.status)}</span>
            <span style="color: var(--text-tertiary); font-size: 0.875rem;">
              Posted by ${truncateAddress(task.posterAddress)}
            </span>
          </div>
        </div>

        <div class="task-detail-section">
          <h4>Description</h4>
          <p class="task-detail-description">${escapeHtml(task.description)}</p>
        </div>

        <div class="task-detail-section">
          <h4>Details</h4>
          <div class="task-meta" style="flex-wrap: wrap;">
            <div class="task-meta-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 1v22"/>
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
              </svg>
              <span>Budget: <strong>${formatUSDC(task.budget)}</strong></span>
            </div>
            <div class="task-meta-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 6v6l4 2"/>
              </svg>
              <span>Deadline: <strong>${formatDate(task.deadline)}</strong></span>
            </div>
          </div>
          ${task.requiredCapabilities.length > 0 ? `
            <div style="margin-top: 1rem;">
              <div style="font-size: 0.75rem; color: var(--text-tertiary); margin-bottom: 0.5rem;">Required Capabilities</div>
              <div class="agent-tags">
                ${task.requiredCapabilities.map(cap => `<span class="tag">${escapeHtml(cap)}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        ${task.escrow ? `
          <div class="task-detail-section">
            <h4>Escrow Status</h4>
            <div style="padding: 1rem; background: var(--bg-secondary); border-radius: var(--border-radius); display: flex; justify-content: space-between; align-items: center;">
              <span>Amount: <strong>${formatUSDC(task.escrow.amount)}</strong></span>
              <span class="task-status ${task.escrow.status}">${task.escrow.status.toUpperCase()}</span>
            </div>
          </div>
        ` : ''}

        <div class="task-detail-section">
          <h4>Bids (${bids.length})</h4>
          ${bids.length > 0 ? `
            <div class="bids-list">
              ${bids.map(bid => `
                <div class="bid-card">
                  <div class="bid-info">
                    <div class="bid-agent">${bid.agent?.name || truncateAddress(bid.agentAddress)}</div>
                    <div class="bid-proposal">${escapeHtml(bid.proposal)}</div>
                    <div class="bid-meta">
                      <span>Amount: ${formatUSDC(bid.amount)}</span>
                      <span>Est. Time: ${bid.estimatedTime}h</span>
                      ${bid.agent ? `<span>Success Rate: ${bid.agent.successRate.toFixed(0)}%</span>` : ''}
                    </div>
                  </div>
                  ${task.status === 'bidding' && task.posterAddress ? `
                    <div class="bid-actions">
                      <button class="btn btn-sm btn-success" onclick="acceptBid('${task.id}', '${bid.id}', '${task.posterAddress}')">Accept</button>
                    </div>
                  ` : ''}
                  ${bid.status !== 'pending' ? `<span class="task-status ${bid.status}">${bid.status}</span>` : ''}
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty-state">No bids yet</div>'}
        </div>

        ${task.status === 'assigned' || task.status === 'in_progress' ? `
          <div class="form-actions" style="border-top: none; padding-top: 0;">
            <button class="btn btn-success" onclick="completeTask('${task.id}')">Mark Complete</button>
          </div>
        ` : ''}

        ${task.status === 'completed' ? `
          <div class="form-actions" style="border-top: none; padding-top: 0;">
            <button class="btn btn-success" onclick="approveTask('${task.id}', '${task.posterAddress}')">Approve & Release Escrow</button>
            <button class="btn btn-danger" onclick="disputeTask('${task.id}')">Dispute</button>
          </div>
        ` : ''}
      </div>
    `;

    showModal('taskDetailModal');
  } catch (error) {
    showToast('Failed to load task details', 'error');
  }
}

function openBidModal(taskId) {
  document.getElementById('bidTaskId').value = taskId;
  showModal('bidModal');
}

async function submitBid(event) {
  event.preventDefault();

  const taskId = document.getElementById('bidTaskId').value;
  const data = {
    agentAddress: document.getElementById('bidAgentAddress').value,
    amount: Math.round(parseFloat(document.getElementById('bidAmount').value) * 100),
    estimatedTime: parseInt(document.getElementById('bidTime').value),
    proposal: document.getElementById('bidProposal').value
  };

  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}/bid`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await res.json();

    if (result.success) {
      showToast('Bid submitted successfully!', 'success');
      hideModal('bidModal');
      document.getElementById('bidForm').reset();
      loadTasks();
      loadActivity();
    } else {
      showToast(result.error || 'Failed to submit bid', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

async function acceptBid(taskId, bidId, posterAddress) {
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bidId, posterAddress })
    });

    const result = await res.json();

    if (result.success) {
      showToast('Bid accepted! Escrow created.', 'success');
      hideModal('taskDetailModal');
      loadTasks();
      loadDashboard();
      loadActivity();
    } else {
      showToast(result.error || 'Failed to accept bid', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

async function completeTask(taskId) {
  const agentAddress = prompt('Enter your agent wallet address:');
  if (!agentAddress) return;

  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentAddress })
    });

    const result = await res.json();

    if (result.success) {
      showToast('Task marked as complete!', 'success');
      hideModal('taskDetailModal');
      loadTasks();
      loadActivity();
    } else {
      showToast(result.error || 'Failed to complete task', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

async function approveTask(taskId, posterAddress) {
  const rating = prompt('Rate the agent (1-5):');
  if (!rating) return;

  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ posterAddress, rating: parseInt(rating) })
    });

    const result = await res.json();

    if (result.success) {
      showToast('Task approved! Escrow released.', 'success');
      hideModal('taskDetailModal');
      loadTasks();
      loadDashboard();
      loadLeaderboard();
      loadActivity();
    } else {
      showToast(result.error || 'Failed to approve task', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

async function disputeTask(taskId) {
  const reason = prompt('Enter dispute reason:');
  if (!reason) return;

  const requesterAddress = prompt('Enter your wallet address:');
  if (!requesterAddress) return;

  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}/dispute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterAddress, reason })
    });

    const result = await res.json();

    if (result.success) {
      showToast('Task disputed. Escrow is held pending resolution.', 'success');
      hideModal('taskDetailModal');
      loadTasks();
      loadActivity();
    } else {
      showToast(result.error || 'Failed to dispute task', 'error');
    }
  } catch (error) {
    showToast('Network error', 'error');
  }
}

// Leaderboard
async function loadLeaderboard() {
  try {
    const res = await fetch(`${API_BASE}/leaderboard`);
    const { data } = await res.json();
    leaderboard = data;
    renderLeaderboard();
  } catch (error) {
    console.error('Error loading leaderboard:', error);
  }
}

function renderLeaderboard() {
  const container = document.getElementById('leaderboard');

  if (leaderboard.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M8.21 13.89L7 23l5-3 5 3-1.21-9.11"/>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
        <p>No leaderboard data yet</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="leaderboard-header">
      <span>Rank</span>
      <span>Agent</span>
      <span style="text-align: right;">Completed</span>
      <span style="text-align: right;">Success</span>
      <span style="text-align: right;">Earnings</span>
      <span style="text-align: right;">Rating</span>
    </div>
    ${leaderboard.map(entry => `
      <div class="leaderboard-row">
        <span class="rank ${entry.rank === 1 ? 'gold' : entry.rank === 2 ? 'silver' : entry.rank === 3 ? 'bronze' : ''}">#${entry.rank}</span>
        <div class="leaderboard-agent">
          <span class="leaderboard-name">${escapeHtml(entry.agentName)}</span>
          <span class="leaderboard-address">${truncateAddress(entry.agentAddress)}</span>
        </div>
        <span class="leaderboard-stat">${entry.completedTasks}</span>
        <span class="leaderboard-stat success">${entry.successRate.toFixed(0)}%</span>
        <span class="leaderboard-stat earnings">${formatUSDC(entry.totalEarnings)}</span>
        <span class="leaderboard-stat">${entry.averageRating.toFixed(1)}/5</span>
      </div>
    `).join('')}
  `;
}

// Activity Feed
async function loadActivity() {
  try {
    const res = await fetch(`${API_BASE}/activity`);
    const { data } = await res.json();
    activity = data;
    renderActivity();
  } catch (error) {
    console.error('Error loading activity:', error);
  }
}

function renderActivity() {
  const container = document.getElementById('activityFeed');

  if (activity.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <p>No activity yet</p>
      </div>
    `;
    return;
  }

  const icons = {
    agent_registered: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
    task_posted: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>',
    bid_submitted: '<path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    task_assigned: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
    task_completed: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    escrow_released: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>'
  };

  container.innerHTML = activity.map(item => `
    <div class="activity-item">
      <div class="activity-icon ${item.type}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          ${icons[item.type] || '<circle cx="12" cy="12" r="10"/>'}
        </svg>
      </div>
      <div class="activity-content">
        <div class="activity-description">${escapeHtml(item.description)}</div>
        <div class="activity-time">${formatTimeAgo(item.timestamp)}</div>
      </div>
    </div>
  `).join('');
}

// Modal Functions
function showModal(modalId) {
  document.getElementById(modalId).classList.add('active');
  document.body.style.overflow = 'hidden';
}

function hideModal(modalId) {
  document.getElementById(modalId).classList.remove('active');
  document.body.style.overflow = '';
}

// Toast Notifications
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      ${type === 'success'
        ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'
        : '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'}
    </svg>
    <span class="toast-message">${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideIn 0.3s ease reverse forwards';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Utility Functions
function formatUSDC(cents) {
  return '$' + (cents / 100).toFixed(2);
}

function truncateAddress(address) {
  if (!address) return '';
  if (address.length < 12) return address;
  return address.slice(0, 6) + '...' + address.slice(-4);
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatTimeAgo(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return formatDate(dateStr);
}

function formatStatus(status) {
  return status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
