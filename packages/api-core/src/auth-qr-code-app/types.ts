export interface QrCodeAppLoginToken {
	token: string;
	encrypted: string;
	/** Token expiry as a Unix timestamp in seconds. */
	expires: number;
}

export type QrCodeAppLoginStatus =
	| { status: 'pending' }
	| { status: 'scanned'; numbers: readonly [ number, number, number ]; device: string }
	| { status: 'approved' }
	| { status: 'consumed' }
	| { status: 'expired' }
	| { status: 'rejected' };

export interface ApproveQrCodeAppLoginArgs {
	token: string;
	chosenNumber: number;
}
