export type DowngradeInfo =
	| {
			to_product_id: number;
			can_change_now: true;
			refund_amount: number;
			/** The refund in the currency's smallest unit (eg: cents). */
			refund_integer: number;
			/** The refund's currency code (eg: USD). */
			refund_currency: string;
	  }
	| {
			to_product_id: number;
			can_change_now: false;
			refund_amount: null;
			refund_integer: null;
			refund_currency: null;
	  };
