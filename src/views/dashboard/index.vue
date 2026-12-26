<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  deptApi,
  dictApi,
  logApi,
  permissionApi,
  roleApi,
  userApi,
  type OperationLogItem,
  type SysDeptDTO,
  type SysMenuDTO,
} from '@/api'
import { useUserStore } from '@/stores/user'
import { formatDateTime, relativeTime } from '@/utils/format'

const router = useRouter()
const userStore = useUserStore()
const loading = ref(false)
const stats = ref({ users: 0, roles: 0, depts: 0, permissions: 0, dicts: 0, logs: 0 })
const recentLogs = ref<OperationLogItem[]>([])

const shortcuts = [
  { title: '用户管理', desc: '维护系统账号与启用状态', path: '/system/user', icon: 'User', permission: 'system:user:list' },
  { title: '角色管理', desc: '配置角色与菜单按钮权限', path: '/system/role', icon: 'UserFilled', permission: 'system:role:list' },
  { title: '部门管理', desc: '维护组织架构与负责人信息', path: '/system/dept', icon: 'OfficeBuilding', permission: 'system:dept:list' },
  { title: '权限管理', desc: '查看目录、菜单与按钮权限', path: '/system/permission', icon: 'Key', permission: 'system:permission:list' },
  { title: '字典管理', desc: '维护编码映射与字典缓存', path: '/system/dict', icon: 'Collection', permission: 'system:dict:list' },
  { title: '操作日志', desc: '追踪登录与业务操作记录', path: '/system/log', icon: 'Tickets', permission: 'system:operationLog:list' },
]

function countNodes(nodes: SysMenuDTO[]): number {
  return nodes.reduce((sum, item) => sum + 1 + (item.children ? countNodes(item.children) : 0), 0)
}

function countDepts(nodes: SysDeptDTO[]): number {
  return nodes.reduce((sum, item) => sum + 1 + (item.children ? countDepts(item.children) : 0), 0)
}

async function loadDashboard() {
  loading.value = true
  try {
    const tasks: Promise<void>[] = []
    if (userStore.hasPermission('system:user:list')) {
      tasks.push(userApi.list({ page: 1, size: 1 }).then((res) => { stats.value.users = res.total ?? 0 }))
    }
    if (userStore.hasPermission('system:role:list')) {
      tasks.push(roleApi.listAll().then((res) => { stats.value.roles = res?.length ?? 0 }))
    }
    if (userStore.hasPermission('system:dept:list')) {
      tasks.push(deptApi.listTree().then((res) => { stats.value.depts = countDepts(res ?? []) }))
    }
    if (userStore.hasPermission('system:permission:list')) {
      tasks.push(permissionApi.listTree().then((res) => { stats.value.permissions = countNodes(res ?? []) }))
    }
    if (userStore.hasPermission('system:dict:list')) {
      tasks.push(dictApi.listAll().then((res) => { stats.value.dicts = res?.length ?? 0 }))
    }
    if (userStore.hasPermission('system:operationLog:list')) {
      tasks.push(logApi.list({ page: 1, size: 5 }).then((res) => {
        stats.value.logs = res.total ?? 0
        recentLogs.value = res.records ?? []
      }))
    }
    await Promise.all(tasks)
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    loading.value = false
  }
}

onMounted(loadDashboard)
</script>

<template>
  <div v-loading="loading">
    <div class="page-header">
      <div>
        <h1 class="page-title">你好，{{ userStore.nickname }}</h1>
        <p class="page-desc">欢迎使用 Admin Pro 后台管理系统，当前角色编码：{{ userStore.roles.join('、') || '—' }}</p>
      </div>
      <el-button :icon="'Refresh'" @click="loadDashboard">刷新数据</el-button>
    </div>

    <div class="stat-grid">
      <div class="page-card stat-card stat-blue">
        <div class="stat-icon"><el-icon><User /></el-icon></div>
        <div class="stat-body">
          <span>系统用户</span>
          <strong>{{ stats.users }}</strong>
        </div>
      </div>
      <div class="page-card stat-card stat-purple">
        <div class="stat-icon"><el-icon><UserFilled /></el-icon></div>
        <div class="stat-body">
          <span>角色数量</span>
          <strong>{{ stats.roles }}</strong>
        </div>
      </div>
      <div class="page-card stat-card stat-green">
        <div class="stat-icon"><el-icon><OfficeBuilding /></el-icon></div>
        <div class="stat-body">
          <span>部门数量</span>
          <strong>{{ stats.depts }}</strong>
        </div>
      </div>
      <div class="page-card stat-card stat-cyan">
        <div class="stat-icon"><el-icon><Key /></el-icon></div>
        <div class="stat-body">
          <span>权限节点</span>
          <strong>{{ stats.permissions }}</strong>
        </div>
      </div>
      <div class="page-card stat-card stat-teal">
        <div class="stat-icon"><el-icon><Collection /></el-icon></div>
        <div class="stat-body">
          <span>字典项</span>
          <strong>{{ stats.dicts }}</strong>
        </div>
      </div>
      <div class="page-card stat-card stat-orange">
        <div class="stat-icon"><el-icon><Tickets /></el-icon></div>
        <div class="stat-body">
          <span>操作日志</span>
          <strong>{{ stats.logs }}</strong>
        </div>
      </div>
    </div>

    <div class="content-grid">
      <div class="page-card section-card">
        <div class="section-header">
          <h2>快捷入口</h2>
          <span>常用功能导航</span>
        </div>
        <div class="shortcut-grid">
          <button
            v-for="item in shortcuts.filter((s) => userStore.hasPermission(s.permission))"
            :key="item.path"
            class="shortcut"
            @click="router.push(item.path)"
          >
            <div class="shortcut-icon"><el-icon><component :is="item.icon" /></el-icon></div>
            <div class="shortcut-text">
              <strong>{{ item.title }}</strong>
              <span>{{ item.desc }}</span>
            </div>
            <el-icon class="shortcut-arrow"><ArrowRight /></el-icon>
          </button>
        </div>
      </div>

      <div v-if="userStore.hasPermission('system:operationLog:list')" class="page-card section-card">
        <div class="section-header">
          <h2>最近操作</h2>
          <el-button link type="primary" @click="router.push('/system/log')">查看全部</el-button>
        </div>
        <el-table :data="recentLogs" size="small" stripe>
          <el-table-column prop="operator" label="操作人" width="100" />
          <el-table-column prop="action" label="操作" min-width="110" show-overflow-tooltip />
          <el-table-column prop="module" label="模块" min-width="110" show-overflow-tooltip />
          <el-table-column prop="success" label="结果" width="76" align="center">
            <template #default="{ row }">
              <el-tag :type="row.success ? 'success' : 'danger'" size="small">
                {{ row.success ? '成功' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="时间" min-width="130">
            <template #default="{ row }">{{ relativeTime(row.createTime) }}</template>
          </el-table-column>
        </el-table>
        <div v-if="!recentLogs.length && !loading" class="empty-hint">暂无操作记录</div>
      </div>
    </div>

    <p class="dashboard-footnote">数据刷新时间：{{ formatDateTime(new Date()) }}</p>
  </div>
</template>

<style scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
}

.stat-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-size: 22px;
  flex-shrink: 0;
}

.stat-blue .stat-icon { background: #e9effd; color: #3b6ef6; }
.stat-purple .stat-icon { background: #f1ebfe; color: #8b5cf6; }
.stat-green .stat-icon { background: #e8f8ef; color: #16a34a; }
.stat-cyan .stat-icon { background: #e6f7fb; color: #06b6d4; }
.stat-teal .stat-icon { background: #e6f6f4; color: #0d9488; }
.stat-orange .stat-icon { background: #fff3e6; color: #f59e0b; }

.stat-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-body span {
  font-size: 13px;
  color: var(--app-muted);
}

.stat-body strong {
  font-size: 26px;
  line-height: 1.1;
  color: #111827;
}

.content-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.section-card {
  padding: 20px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.section-header h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.section-header > span {
  font-size: 12px;
  color: #9ca3af;
}

.shortcut-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.shortcut {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  text-align: left;
  border: 1px solid var(--app-border);
  border-radius: 9px;
  background: #fbfcfe;
  cursor: pointer;
  transition: all 0.2s;
}

.shortcut:hover {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  transform: translateY(-1px);
}

.shortcut-icon {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: #e9effd;
  color: var(--el-color-primary);
  font-size: 17px;
  flex-shrink: 0;
}

.shortcut-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.shortcut-text strong {
  font-size: 13px;
  color: #1f2937;
}

.shortcut-text span {
  font-size: 11px;
  color: #9ca3af;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shortcut-arrow {
  margin-left: auto;
  color: #c0c9d8;
  flex-shrink: 0;
}

.empty-hint {
  padding: 24px 0;
  text-align: center;
  color: #9ca3af;
  font-size: 13px;
}

.dashboard-footnote {
  margin: 16px 0 0;
  text-align: right;
  font-size: 12px;
  color: #9ca3af;
}

@media (max-width: 1100px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .content-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .shortcut-grid {
    grid-template-columns: 1fr;
  }
}
</style>
