/**
 * Todas las claves que la app guarda en el navegador, en un solo lugar. Sirve para auditar qué se guarda,
 * para que el respaldo sepa qué copiar y para migrar cada una al backend cuando llegue (Fase 1).
 * Los nombres NO se pueden cambiar sin migrar los datos que la gente ya tiene guardados.
 */
export const STORAGE_KEYS = {
  // Datos del negocio (futuras tablas del backend)
  leads: 'radar_saved_leads',
  tracked: 'radar_activity_log',
  searches: 'radar_search_log',
  blocked: 'radar_do_not_contact',
  events: 'radar_events',
  // Perfil y ajustes (futura tabla de configuración por organización)
  sellerProfile: 'radar_seller_profile',
  quota: 'radar_quota_settings',
  outreachSettings: 'radar_outreach_settings',
  aiSettings: 'radar.ai.v1',
  solutionChoice: 'radar_solution_choice',
  favoriteSearches: 'radar_favorite_searches',
  // Estado de la interfaz (se queda en el navegador)
  pendingSend: 'radar_pending_send',
  queueSnooze: 'radar_queue_snooze',
  notifyState: 'radar_notify_state',
  installDismissed: 'radar_install_dismissed',
  lastBackupAt: 'radar_last_backup_at',
  firstSeenAt: 'radar_first_seen_at',
  backupSnoozeUntil: 'radar_backup_snooze_until',
  syncState: 'radar_sync_state',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
