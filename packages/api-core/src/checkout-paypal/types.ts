/**
 * Named for the wire shape: `@automattic/calypso-paypal` exports its own
 * `PayPalConfiguration`, which is this data after camelCasing.
 */
export interface PayPalConfigurationResponse {
	client_id: string | undefined;
}

export type PayPalPPCPConfirmPaymentResponse =
	| { success: true }
	| {
			error: string;
			message: string;
	  };
