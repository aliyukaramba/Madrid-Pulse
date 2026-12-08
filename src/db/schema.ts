// Drizzle schema. Must mirror migrations/0001_init.sql.
import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['owner', 'admin', 'viewer'] }).notNull().default('owner'),
  failedLoginCount: integer('failed_login_count').notNull().default(0),
  lockedUntil: integer('locked_until'),
  lastLoginAt: integer('last_login_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const players = sqliteTable(
  'players',
  {
    id: text('id').primaryKey(),
    fullName: text('full_name').notNull(),
    position: text('position', { enum: ['GK', 'DF', 'MF', 'FW'] }),
    shirtNumber: integer('shirt_number'),
    photoUrl: text('photo_url'),
    photoR2Key: text('photo_r2_key'),
    photoContentType: text('photo_content_type'),
    photoRightsAttested: integer('photo_rights_attested').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    source: text('source').notNull().default('manual'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('players_active_idx').on(t.isActive), index('players_position_idx').on(t.position)],
);

export const NEWS_STATUSES = [
  'DISCOVERED', 'QUEUED', 'CLASSIFIED', 'IGNORED', 'NEEDS_REVIEW', 'CONTENT_READY', 'PUBLISHED', 'FAILED',
] as const;
export type NewsStatus = (typeof NEWS_STATUSES)[number];

export const NEWS_CATEGORIES = [
  'STARTING_XI', 'SQUAD_ANNOUNCEMENT', 'INJURY_UPDATE', 'TRANSFER_NEWS', 'PLAYER_ANNOUNCEMENT',
  'MATCH_RESULT', 'MATCHDAY', 'TRAINING_NEWS', 'PRESS_CONFERENCE', 'CLUB_ANNOUNCEMENT', 'OTHER',
] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export const news = sqliteTable(
  'news',
  {
    id: text('id').primaryKey(),
    xPostId: text('x_post_id').notNull().unique(),
    authorXId: text('author_x_id').notNull(),
    text: text('text').notNull(),
    sourceUrl: text('source_url').notNull(),
    postedAt: integer('posted_at').notNull(),
    mediaJson: text('media_json'),
    category: text('category', { enum: NEWS_CATEGORIES }),
    importanceScore: real('importance_score'),
    aiSummary: text('ai_summary'),
    extractedJson: text('extracted_json'),
    aiModel: text('ai_model'),
    status: text('status', { enum: NEWS_STATUSES }).notNull().default('DISCOVERED'),
    errorMessage: text('error_message'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('news_status_idx').on(t.status), index('news_posted_at_idx').on(t.postedAt)],
);

export const generatedContent = sqliteTable(
  'generated_content',
  {
    id: text('id').primaryKey(),
    newsId: text('news_id').notNull().references(() => news.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    template: text('template'),
    caption: text('caption'),
    captionLanguage: text('caption_language').notNull().default('en'),
    imageR2Key: text('image_r2_key'),
    imagePublicUrl: text('image_public_url'),
    renderAttempts: integer('render_attempts').notNull().default(0),
    renderedAt: integer('rendered_at'),
    status: text('status', { enum: ['DRAFT', 'READY', 'PUBLISHING', 'PUBLISHED', 'DELETED'] })
      .notNull()
      .default('DRAFT'),
    errorMessage: text('error_message'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('generated_content_news_idx').on(t.newsId), index('generated_content_status_idx').on(t.status)],
);

export const publishedPosts = sqliteTable(
  'published_posts',
  {
    id: text('id').primaryKey(),
    generatedContentId: text('generated_content_id').notNull().unique().references(() => generatedContent.id),
    newsId: text('news_id').notNull().references(() => news.id),
    xPostId: text('x_post_id').notNull().unique(),
    xMediaId: text('x_media_id'),
    publishedAt: integer('published_at').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('published_posts_published_at_idx').on(t.publishedAt)],
);

export const automationSettings = sqliteTable('automation_settings', {
  id: integer('id').primaryKey(),
  monitoringEnabled: integer('monitoring_enabled').notNull().default(1),
  monitoringIntervalMinutes: integer('monitoring_interval_minutes').notNull().default(5),
  publishingEnabled: integer('publishing_enabled').notNull().default(0),
  killSwitch: integer('kill_switch').notNull().default(0),
  dailyPublishLimit: integer('daily_publish_limit').notNull().default(5),
  aiConfidenceThreshold: real('ai_confidence_threshold').notNull().default(0.9),
  enabledCategories: text('enabled_categories').notNull(),
  graphicStyle: text('graphic_style').notNull().default('modern-sports-media'),
  captionLanguage: text('caption_language').notNull().default('en'),
  maxRetryAttempts: integer('max_retry_attempts').notNull().default(5),
  updatedAt: integer('updated_at').notNull(),
});

export const apiConnections = sqliteTable('api_connections', {
  id: text('id').primaryKey(),
  provider: text('provider', { enum: ['x', 'openai', 'cloudflare_r2'] }).notNull().unique(),
  accountId: text('account_id'),
  displayName: text('display_name'),
  status: text('status', { enum: ['NOT_CONNECTED', 'CONNECTED', 'ERROR', 'RATE_LIMITED', 'MOCK'] })
    .notNull()
    .default('NOT_CONNECTED'),
  monitoredAccountId: text('monitored_account_id'),
  monitoredDisplayName: text('monitored_display_name'),
  lastCheckedAt: integer('last_checked_at'),
  lastError: text('last_error'),
  rateLimitedUntil: integer('rate_limited_until'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const processingLogs = sqliteTable(
  'processing_logs',
  {
    id: text('id').primaryKey(),
    level: text('level', { enum: ['DEBUG', 'INFO', 'WARN', 'ERROR'] }).notNull(),
    event: text('event').notNull(),
    message: text('message').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    metadataJson: text('metadata_json'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('processing_logs_created_idx').on(t.createdAt), index('processing_logs_event_idx').on(t.event)],
);

export const queueJobs = sqliteTable(
  'queue_jobs',
  {
    id: text('id').primaryKey(),
    queueName: text('queue_name').notNull(),
    jobType: text('job_type').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    status: text('status', { enum: ['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'DEAD'] })
      .notNull()
      .default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('queue_jobs_status_idx').on(t.status)],
);

export const scheduledTasks = sqliteTable('scheduled_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  cronExpression: text('cron_expression').notNull(),
  enabled: integer('enabled').notNull().default(1),
  lastRunAt: integer('last_run_at'),
  nextRunAt: integer('next_run_at'),
  lastStatus: text('last_status'),
  cursor: text('cursor'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});
