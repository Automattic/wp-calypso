const GIFT_CLAIM_PATH = /^\/checkout\/gift\/claim\/([1-9]\d*)\/([a-zA-Z0-9]+)$/;

export type GiftClaimTarget = {
	blogId: number;
	claimKey: string;
};

export function getGiftClaimPath( { blogId, claimKey }: GiftClaimTarget ) {
	return `/checkout/gift/claim/${ blogId }/${ claimKey }`;
}

export function parseGiftClaimPath( url: unknown ): GiftClaimTarget | null {
	if ( typeof url !== 'string' ) {
		return null;
	}

	let path = url.split( /[?#]/ )[ 0 ];
	if ( ! path.startsWith( '/' ) ) {
		const origin = typeof window === 'undefined' ? 'https://wordpress.com' : window.location.origin;
		if ( ! path.startsWith( origin + '/' ) ) {
			return null;
		}
		path = path.slice( origin.length );
	}

	const match = GIFT_CLAIM_PATH.exec( path );
	return match ? { blogId: Number( match[ 1 ] ), claimKey: match[ 2 ] } : null;
}
