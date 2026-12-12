export interface NetworkSite {
	id: number;
	name: string;
	url: string;
	host: string;
	icon?: string | null;
	feed_id?: number;
	likes: number;
	followers?: number;
	cats: string[];
	topTags: string[];
	sample: { title: string; url: string; image: string };
	x: number;
	y: number;
	links: number[];
}

export interface NetworkSnapshot {
	categories: string[];
	hubs: Record< string, number[] >;
	sites: NetworkSite[];
}

export interface Viewport {
	x: number;
	y: number;
	k: number;
}

export type TopicKind = 'category' | 'tag';

export interface Topic {
	kind: TopicKind;
	name: string;
	siteIds: number[];
	x: number;
	y: number;
	extent: number;
	labelX: number;
	labelY: number;
}
