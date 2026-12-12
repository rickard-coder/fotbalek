ALTER TABLE `match` ADD `role_swaps` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `match_player` ADD `role` text;