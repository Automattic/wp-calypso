export interface ReadShareInviteRequest {
	code: string;
	blogId: number;
	postId: number;
}

export type ReadShareInviteResponse =
	| { eligible: false }
	| {
			eligible: true;
			signed_in: boolean;
			sharer: { display_name: string; avatar_url: string };
			blog: { ID: number; name: string; URL: string };
	  };

export interface SubscribeReadShareInviteParams {
	code: string;
	blogId: number;
	url: string;
}
