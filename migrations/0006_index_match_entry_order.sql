DROP INDEX `match_status_played_at_idx`;--> statement-breakpoint
CREATE INDEX `match_status_played_at_idx` ON `match` (`status`,`played_at`,`created_at`,`id`);