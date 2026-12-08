// src/renderer/i18n/locales.ts

export const zh = {
  // 通用
  appName: 'SMB Mounter',
  loading: '加载中...',
  refresh: '刷新',
  refreshing: '刷新中...',
  settings: '设置',
  mounts: '共享',
  cancel: '取消',
  save: '保存',
  delete: '删除',
  edit: '编辑',
  add: '添加共享',
  confirm: '确认',
  close: '关闭',
  retry: '重试',
  confirmDeleteTitle: '删除共享配置',
  confirmDelete: '确定要删除「{name}」这个共享配置吗？远端文件不会被删除。',
  confirmUnmountOnDelete: '同时卸载此共享（当前已挂载）',
  back: '返回',

  // 摘要
  summary: {
    mounted: '{count} 已挂载',
    errors: '{count} 错误',
    autoRetry: '{count} 自动重试',
    empty: '暂无共享',
    mountedFraction: '{mounted} / {total} 已挂载',
    allHealthy: '全部就绪',
    needsAttentionCount: '{count} 项需要关注',
    monitorInterval: '每 {seconds} 秒自动巡检'
  },

  // 侧栏导航
  sidebar: {
    views: '视图',
    allShares: '全部共享',
    mountedShares: '已挂载',
    attentionShares: '需要关注',
    servers: 'SMB 服务器',
    showAllShares: '查看全部共享',
    filteredEmptyTitle: '此视图下暂无共享',
    filteredEmptyHint: '当前筛选条件下没有匹配的共享配置。'
  },

  // 状态
  status: {
    mounted: '已挂载',
    disconnected: '未连接',
    error: '错误',
    pending: '挂载中...'
  },

  // 操作
  actions: {
    mount: '挂载',
    unmount: '卸载',
    retry: '重试',
    openInFinder: '打开 Finder',
    more: '更多操作',
    copyPath: '复制本机路径',
    pathCopied: '已复制路径',
    mountAll: '全部挂载',
    unmountAll: '全部卸载',
    missingPasswordBadge: '需补全密码',
    missingPasswordHint: '点击编辑并补全密码后即可挂载'
  },

  // 挂载表单
  form: {
    name: '名称',
    server: '服务器地址',
    serverPlaceholder: '例如: FNNAS.local',
    shareName: '共享名称',
    shareNamePlaceholder: '例如: UNRAID',
    username: '用户名',
    password: '密码',
    passwordPlaceholderEdit: '留空保持原密码',
    showPassword: '显示密码',
    hidePassword: '隐藏密码',
    mountPath: '本机挂载点',
    mountPathPlaceholder: '/Users/Shared/SMB',
    autoMount: '开机自动挂载',
    autoRetry: '断开自动重试',
    retryInterval: '重试间隔 (秒)',
    addTitle: '添加共享',
    editTitle: '编辑共享',
    choose: '选择…',
    locationSection: '共享位置',
    credentialsSection: '凭据',
    automationSection: '自动化',
    browseMode: '浏览发现',
    manualMode: '手动输入',
    discoverServers: '发现 SMB 服务器',
    discoveringServers: '正在发现...',
    noServers: '未发现 SMB 服务器',
    selectServer: '选择 SMB 服务器',
    listShares: '列出共享',
    listingShares: '正在列出...',
    noSharesFound: '这台 SMB 服务器上未发现可访问的共享。',
    showHiddenShares: '显示隐藏共享',
    alreadySaved: '已添加',
    selectedShare: '已选中',
    saveAndMount: '保存并挂载',
    saveOnly: '仅保存',
    localMountPoint: '本机挂载点',
    displayName: '显示名称',
    discoveryHint: '发现局域网中的 SMB 服务器，然后选择服务器暴露的共享。',
    credentialsHint: '输入凭据后列出这台 SMB 服务器上的共享。凭据只会在保存时写入配置。',
    chooseMountedShare: '选择已挂载共享',
    chooseMountPath: '选择路径',
    chooseMountedShareHint: '从系统中已挂载的 SMB 共享自动填充服务器、共享名称和路径。',
    chooseMountPathHint: '选择这个共享在本机使用的挂载路径；缺失的目录会自动创建。',
    sharePrefix: '共享',
    localMountPrefix: '本机',
    testConnection: '测试连接',
    testingConnection: '正在测试...',
    testSuccessReachable: '连接正常（TCP 445 可达，{ms} ms）',
    testSuccessVerified: '连接与凭据验证通过（{ms} ms）',
    testFailed: '连接测试失败',
    validation: {
      nameRequired: '请输入共享显示名称',
      serverRequired: '请输入 SMB 服务器地址',
      serverInvalid: '服务器地址应为主机名或 IP，不能包含空格或斜杠',
      shareNameRequired: '请输入共享名称',
      shareNameInvalid: '共享名称不能包含路径分隔符',
      usernameRequired: '请输入用户名',
      passwordRequired: '请输入密码',
      mountPathRequired: '请输入本机挂载点路径',
      mountPathInvalid: '本机挂载点必须是绝对路径且不能为根目录 /',
      selectServerRequired: '请先选择一台 SMB 服务器',
      listSharesFailed: '无法列出该 SMB 服务器上的共享，请检查网络与账号密码',
      discoverServersFailed: '无法发现局域网 SMB 服务器',
      chooseDirectoryFailed: '无法打开目录选择器',
      saveFailed: '保存共享配置失败'
    }
  },

  // 列表
  list: {
    emptyTitle: '暂无共享',
    emptyHint: '添加一个 SMB 共享，或导入系统中已挂载的共享，就能在这里一键管理。'
  },

  // 设置
  settingsPage: {
    title: '通用设置',
    launchAtLogin: '开机启动',
    showNotifications: '显示通知',
    defaultMountPath: '默认挂载路径',
    checkInterval: '状态检查间隔 (秒)',
    checkIntervalRange: '范围 5–300 秒，失焦或按回车保存',
    invalidMountPath: '请输入有效的绝对路径（不能为根目录 /）',
    invalidCheckInterval: '请输入 5 到 300 之间的整数',
    language: '语言',
    languageZh: '中文',
    languageEn: 'English',
    theme: '外观',
    themeOptions: {
      system: '跟随系统',
      light: '浅色',
      dark: '深色'
    },
    diagnosticMode: '诊断模式',
    diagnosticModeHint: '开启后记录本地诊断日志，包含服务器、共享、用户名和挂载路径等非密码字段。',
    openDiagnosticLog: '打开日志文件',
    localNetwork: '本地网络权限',
    localNetworkHint: '前往“隐私与安全”中的“本地网络”，确认 SMB Mounter 已被允许访问局域网。',
    openLocalNetworkSettings: '打开本地网络设置'
  },

  mountDiagnostics: {
    errorType: '错误类别',
    category: {
      network: '网络连接',
      authentication: '身份验证',
      'share-not-found': '找不到共享',
      'mount-directory': '本机挂载目录',
      timeout: '连接超时',
      unknown: '尚未确认'
    },
    recommendation: {
      network: '检查服务器地址、局域网连接和 SMB 服务是否可用。',
      authentication: '检查账号凭据和共享访问权限，然后重新尝试挂载。',
      'share-not-found': '检查共享名称是否正确，以及该共享是否仍在服务器上提供。',
      'mount-directory': '检查本机挂载路径是否可用，并确认当前账户有访问权限。',
      timeout: '检查网络连接后再次尝试；服务器响应可能较慢。',
      unknown: '原因尚无法确认。请检查网络和共享地址，并在“系统设置 → 隐私与安全 → 本地网络”中核对 SMB Mounter 权限。'
    },
    retrySuggested: '建议手动重试。',
    showDetails: '查看诊断详情',
    originalError: '原始错误（已脱敏）',
    attemptId: '尝试 ID',
    stage: '阶段',
    duration: '耗时',
    exitStatus: '退出状态',
    notAvailable: '未提供',
    networkProbe: '应用进程 TCP 445 探针',
    networkReachable: '应用进程可以连接 TCP 445；这不代表身份验证或共享权限已验证。',
    networkUnreachable: '应用进程无法连接 TCP 445。',
    networkNotAttempted: '未执行 TCP 445 探针。'
  },

  // 导入
  import: {
    title: '导入系统挂载',
    description: '检测系统中已挂载的 SMB 共享（导入后需在编辑中补全密码以支持断线重连）',
    detected: '检测到 {count} 个挂载',
    noMounts: '未检测到系统 SMB 挂载',
    detectFailed: '检测系统 SMB 挂载失败',
    importSelected: '导入选中',
    importing: '正在导入...',
    importPartialFailed: '已导入 {imported} 个，{failed} 个失败：{details}',
    importSuccess: '已导入 {count} 个共享配置',
    alreadyAdded: '已添加',
    selectAll: '全选',
    deselectAll: '取消全选',
    name: '名称',
    server: '服务器',
    share: '共享',
    path: '路径'
  },

  // Toast 提示
  toast: {
    mounted: '已挂载「{name}」',
    unmounted: '已卸载「{name}」',
    deleted: '已删除共享配置「{name}」',
    batchMountDone: '批量挂载完成：成功 {succeeded} 个，失败 {failed} 个',
    batchUnmountDone: '批量卸载完成：成功 {succeeded} 个，失败 {failed} 个',
    batchNothingToMount: '所有共享均已挂载',
    batchNothingToUnmount: '当前没有已挂载的共享'
  },

  // 错误
  errors: {
    mountFailed: '挂载失败',
    unmountFailed: '卸载失败',
    retryFailed: '重试失败',
    openInFinderFailed: '无法在 Finder 中打开',
    openDiagnosticLogFailed: '无法打开诊断日志',
    openLocalNetworkSettingsFailed: '无法打开本地网络设置',
    copyPathFailed: '复制路径失败',
    deleteFailed: '删除共享配置失败'
  }
}

export const en = {
  // Common
  appName: 'SMB Mounter',
  loading: 'Loading...',
  refresh: 'Refresh',
  refreshing: 'Refreshing...',
  settings: 'Settings',
  mounts: 'Shares',
  cancel: 'Cancel',
  save: 'Save',
  delete: 'Delete',
  edit: 'Edit',
  add: 'Add Share',
  confirm: 'Confirm',
  close: 'Close',
  retry: 'Retry',
  confirmDeleteTitle: 'Delete Share Configuration',
  confirmDelete: 'Delete share configuration "{name}"? Remote files will not be deleted.',
  confirmUnmountOnDelete: 'Also unmount this share (currently mounted)',
  back: 'Back',

  // Summary
  summary: {
    mounted: '{count} mounted',
    errors: '{count} error(s)',
    autoRetry: '{count} auto-retry',
    empty: 'No shares',
    mountedFraction: '{mounted} of {total} mounted',
    allHealthy: 'All connected',
    needsAttentionCount: '{count} need attention',
    monitorInterval: 'Checks every {seconds}s'
  },

  // Sidebar navigation
  sidebar: {
    views: 'Views',
    allShares: 'All Shares',
    mountedShares: 'Mounted',
    attentionShares: 'Needs Attention',
    servers: 'SMB Servers',
    showAllShares: 'Show All Shares',
    filteredEmptyTitle: 'No matching shares',
    filteredEmptyHint: 'No saved shares match the current filter.'
  },

  // Status
  status: {
    mounted: 'Mounted',
    disconnected: 'Disconnected',
    error: 'Error',
    pending: 'Connecting...'
  },

  // Actions
  actions: {
    mount: 'Mount',
    unmount: 'Unmount',
    retry: 'Retry',
    openInFinder: 'Open Finder',
    more: 'More actions',
    copyPath: 'Copy local path',
    pathCopied: 'Path copied',
    mountAll: 'Mount All',
    unmountAll: 'Unmount All',
    missingPasswordBadge: 'Password needed',
    missingPasswordHint: 'Click to edit and save a password for mounting'
  },

  // Mount Form
  form: {
    name: 'Name',
    server: 'Server Address',
    serverPlaceholder: 'e.g.: FNNAS.local',
    shareName: 'Share Name',
    shareNamePlaceholder: 'e.g.: UNRAID',
    username: 'Username',
    password: 'Password',
    passwordPlaceholderEdit: 'Leave empty to keep original',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    mountPath: 'Local Mount Path',
    mountPathPlaceholder: '/Users/Shared/SMB',
    autoMount: 'Auto-mount on startup',
    autoRetry: 'Auto-retry on disconnect',
    retryInterval: 'Retry Interval (seconds)',
    addTitle: 'Add Share',
    editTitle: 'Edit Share',
    choose: 'Choose...',
    locationSection: 'Share Location',
    credentialsSection: 'Credentials',
    automationSection: 'Automation',
    browseMode: 'Browse',
    manualMode: 'Manual',
    discoverServers: 'Discover SMB Servers',
    discoveringServers: 'Discovering...',
    noServers: 'No SMB servers found',
    selectServer: 'Select SMB Server',
    listShares: 'List Shares',
    listingShares: 'Listing...',
    noSharesFound: 'No accessible shares were found on this SMB server.',
    showHiddenShares: 'Show hidden shares',
    alreadySaved: 'Already added',
    selectedShare: 'Selected',
    saveAndMount: 'Save and Mount',
    saveOnly: 'Save Only',
    localMountPoint: 'Local Mount Point',
    displayName: 'Display Name',
    discoveryHint: 'Find SMB servers on the local network, then select a share exposed by a server.',
    credentialsHint: 'Enter credentials to list shares on this SMB server. Credentials are only stored when you save.',
    chooseMountedShare: 'Choose Mounted Share',
    chooseMountPath: 'Choose Path',
    chooseMountedShareHint: 'Fill server, share name, and path from an SMB share already mounted by the system.',
    chooseMountPathHint: 'Choose the local path for this share; missing directories are created automatically.',
    sharePrefix: 'Share',
    localMountPrefix: 'Local',
    testConnection: 'Test Connection',
    testingConnection: 'Testing...',
    testSuccessReachable: 'Reachable on TCP 445 ({ms} ms)',
    testSuccessVerified: 'Connection and credentials verified ({ms} ms)',
    testFailed: 'Connection test failed',
    validation: {
      nameRequired: 'Please enter a share name',
      serverRequired: 'Please enter an SMB server address',
      serverInvalid: 'Server must be a hostname or IP without spaces or slashes',
      shareNameRequired: 'Please enter a share name',
      shareNameInvalid: 'Share name must not contain path separators',
      usernameRequired: 'Please enter a username',
      passwordRequired: 'Please enter a password',
      mountPathRequired: 'Please enter a local mount path',
      mountPathInvalid: 'Mount path must be an absolute path below root /',
      selectServerRequired: 'Please select an SMB server first',
      listSharesFailed: 'Failed to list SMB shares. Check network and credentials.',
      discoverServersFailed: 'Failed to discover SMB servers on the local network',
      chooseDirectoryFailed: 'Failed to open directory picker',
      saveFailed: 'Failed to save share configuration'
    }
  },

  // List
  list: {
    emptyTitle: 'No shares',
    emptyHint: 'Add an SMB share or import existing system mounts to manage them here.'
  },

  // Settings
  settingsPage: {
    title: 'General Settings',
    launchAtLogin: 'Launch at login',
    showNotifications: 'Show notifications',
    defaultMountPath: 'Default mount path',
    checkInterval: 'Status check interval (seconds)',
    checkIntervalRange: '5–300 seconds, saved on blur or Enter',
    invalidMountPath: 'Enter a valid absolute path below root /',
    invalidCheckInterval: 'Enter an integer between 5 and 300',
    language: 'Language',
    languageZh: '中文',
    languageEn: 'English',
    theme: 'Appearance',
    themeOptions: {
      system: 'System',
      light: 'Light',
      dark: 'Dark'
    },
    diagnosticMode: 'Diagnostic Mode',
    diagnosticModeHint: 'Writes local diagnostic logs with non-password fields such as server, share, username, and mount path.',
    openDiagnosticLog: 'Open Log File',
    localNetwork: 'Local Network Permission',
    localNetworkHint: 'Open Privacy & Security > Local Network and allow SMB Mounter to access your local network.',
    openLocalNetworkSettings: 'Open Local Network Settings'
  },

  mountDiagnostics: {
    errorType: 'Error type',
    category: {
      network: 'Network connection',
      authentication: 'Authentication',
      'share-not-found': 'Share not found',
      'mount-directory': 'Local mount directory',
      timeout: 'Connection timeout',
      unknown: 'Not yet identified'
    },
    recommendation: {
      network: 'Check the server address, local network connection, and SMB service.',
      authentication: 'Check the account credentials and share access permissions, then try mounting again.',
      'share-not-found': 'Check that the share name is correct and still provided by the server.',
      'mount-directory': 'Check that the local mount path is available and your account can access it.',
      timeout: 'Check the network connection and try again; the server may be slow to respond.',
      unknown: 'The cause is not yet confirmed. Check the network and share address, and review SMB Mounter in System Settings > Privacy & Security > Local Network.'
    },
    retrySuggested: 'Manual retry is recommended.',
    showDetails: 'View diagnostic details',
    originalError: 'Original error (redacted)',
    attemptId: 'Attempt ID',
    stage: 'Stage',
    duration: 'Duration',
    exitStatus: 'Exit status',
    notAvailable: 'Not provided',
    networkProbe: 'App-process TCP 445 probe',
    networkReachable: 'The app process can reach TCP 445; this does not verify authentication or share permissions.',
    networkUnreachable: 'The app process cannot reach TCP 445.',
    networkNotAttempted: 'The TCP 445 probe was not attempted.'
  },

  // Import
  import: {
    title: 'Import System Mounts',
    description: 'Detect SMB shares already mounted on the system (edit later to save password for reconnect)',
    detected: 'Detected {count} mount(s)',
    noMounts: 'No system SMB mounts detected',
    detectFailed: 'Failed to detect system SMB mounts',
    importSelected: 'Import Selected',
    importing: 'Importing...',
    importPartialFailed: 'Imported {imported}, {failed} failed: {details}',
    importSuccess: 'Imported {count} share configuration(s)',
    alreadyAdded: 'Already added',
    selectAll: 'Select All',
    deselectAll: 'Deselect All',
    name: 'Name',
    server: 'Server',
    share: 'Share',
    path: 'Path'
  },

  // Toast notifications
  toast: {
    mounted: 'Mounted "{name}"',
    unmounted: 'Unmounted "{name}"',
    deleted: 'Deleted share configuration "{name}"',
    batchMountDone: 'Batch mount finished: {succeeded} succeeded, {failed} failed',
    batchUnmountDone: 'Batch unmount finished: {succeeded} succeeded, {failed} failed',
    batchNothingToMount: 'All shares are already mounted',
    batchNothingToUnmount: 'No shares are currently mounted'
  },

  // Errors
  errors: {
    mountFailed: 'Mount failed',
    unmountFailed: 'Unmount failed',
    retryFailed: 'Retry failed',
    openInFinderFailed: 'Failed to open in Finder',
    openDiagnosticLogFailed: 'Failed to open diagnostic log',
    openLocalNetworkSettingsFailed: 'Failed to open Local Network settings',
    copyPathFailed: 'Failed to copy path',
    deleteFailed: 'Failed to delete share configuration'
  }
}

// Type definitions are in index.ts
