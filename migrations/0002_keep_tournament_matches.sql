PRAGMA foreign_keys=OFF;--> statement-breakpoint
-- DROP TABLE `match` cascades into match_player and match_segment even here, so their rows are set aside and put back.
CREATE TABLE `__keep_match_player` AS SELECT `match_id`, `side`, `position`, `player_id` FROM `match_player`;--> statement-breakpoint
CREATE TABLE `__keep_match_segment` AS SELECT `id`, `match_id`, `started_at`, `ended_at` FROM `match_segment`;--> statement-breakpoint
CREATE TABLE `__new_match` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`score_blue` integer DEFAULT 0 NOT NULL,
	`score_orange` integer DEFAULT 0 NOT NULL,
	`goal_log` text DEFAULT '[]' NOT NULL,
	`last_score_at` integer,
	`played_at` integer NOT NULL,
	`duration_ms` integer,
	`tournament_id` text,
	`stage` text,
	`bracket_round` integer,
	`bracket_slot` integer,
	`blue_entrant_id` text,
	`orange_entrant_id` text,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`tournament_id`) REFERENCES `tournament`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`blue_entrant_id`) REFERENCES `entrant`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`orange_entrant_id`) REFERENCES `entrant`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_match`("id", "mode", "status", "score_blue", "score_orange", "goal_log", "last_score_at", "played_at", "duration_ms", "tournament_id", "stage", "bracket_round", "bracket_slot", "blue_entrant_id", "orange_entrant_id", "created_by", "created_at", "updated_at", "deleted_at", "version") SELECT "id", "mode", "status", "score_blue", "score_orange", "goal_log", "last_score_at", "played_at", "duration_ms", "tournament_id", "stage", "bracket_round", "bracket_slot", "blue_entrant_id", "orange_entrant_id", "created_by", "created_at", "updated_at", "deleted_at", "version" FROM `match`;--> statement-breakpoint
DROP TABLE `match`;--> statement-breakpoint
ALTER TABLE `__new_match` RENAME TO `match`;--> statement-breakpoint
INSERT INTO `match_player`(`match_id`, `side`, `position`, `player_id`) SELECT `match_id`, `side`, `position`, `player_id` FROM `__keep_match_player`;--> statement-breakpoint
INSERT INTO `match_segment`(`id`, `match_id`, `started_at`, `ended_at`) SELECT `id`, `match_id`, `started_at`, `ended_at` FROM `__keep_match_segment`;--> statement-breakpoint
DROP TABLE `__keep_match_player`;--> statement-breakpoint
DROP TABLE `__keep_match_segment`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `match_played_at_idx` ON `match` (`played_at`);--> statement-breakpoint
CREATE INDEX `match_tournament_id_idx` ON `match` (`tournament_id`);