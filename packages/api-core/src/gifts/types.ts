export interface WpcomGift {
	recipient_name: string;
	recipient_email: string;
	has_message: boolean;
	claim_url: string;
	is_claimed: boolean;
}

export interface WpcomGiftClaim {
	buyer_name: string;
	recipient_name: string;
	recipient_email?: string;
	message: string;
	product_slug: string;
	product_name: string;
	is_claimed: boolean;
}

export interface WpcomGiftClaimResult {
	blog_id: number;
	subscription_id: number;
	expiry: string;
}
