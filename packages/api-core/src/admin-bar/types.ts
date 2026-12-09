/**
 * The daily Stats chart a Jetpack site asks for on its `stats` node: how many days, and the Stats link for them.
 */
export interface AdminBarStatsChart {
	days: number;
	url: string;
}

export interface AdminBarNode {
	id: string;
	title: string | false;
	parent: string | false;
	href: string;
	group: boolean;
	meta?: {
		menu_title?: string;
		title?: string;
		class?: string;
		icon?: string;
		route?: string;
		target?: string;
		rel?: string;
		jetpack_stats_chart?: AdminBarStatsChart;
	};
}

export interface AdminBarResponse {
	nodes: AdminBarNode[];
}
