import { useCurrentSupportInteraction } from '@automattic/odie-client/src/data/use-current-support-interaction';
import { useManageSupportInteraction } from '@automattic/odie-client/src/data/use-manage-support-interaction';
import type { SupportInteraction } from '@automattic/odie-client';

/** Nothing else adds `help-center` events yet. The type keeps these apart from any that come later. */
const EVENT_SOURCE = 'help-center';
const EVENT_TYPE = 'woo_ticket';

type WooTicketEventMetadata = { type: typeof EVENT_TYPE; vendor_name: string | null };

export type WooSentTicket = { vendorName: string | null };

function getSentTicket( interaction: SupportInteraction | undefined ): WooSentTicket | null {
	const event = interaction?.events.find(
		( { event_source, metadata } ) =>
			event_source === EVENT_SOURCE &&
			( metadata as Partial< WooTicketEventMetadata > | undefined )?.type === EVENT_TYPE
	);

	return event
		? { vendorName: ( event.metadata as WooTicketEventMetadata ).vendor_name ?? null }
		: null;
}

/**
 * An AI chat gets one ticket. Once the Help Center sends it, it's recorded on the chat's support
 * interaction, where it survives page loads and other devices, so a later request for a person in
 * the same chat shows that ticket instead of sending another. A new chat starts a new interaction.
 */
export function useWooSentTicket() {
	const { data: interaction, isLoading } = useCurrentSupportInteraction();
	const { addEventToInteraction } = useManageSupportInteraction();

	const recordSentTicket = ( odieId: number | null | undefined, vendorName: string | null ) => {
		if ( ! interaction || ! odieId ) {
			return;
		}

		const metadata: WooTicketEventMetadata = { type: EVENT_TYPE, vendor_name: vendorName };

		// Without the record, a later request sends another ticket, as before, so a failure is fine.
		addEventToInteraction( {
			interactionId: interaction.uuid,
			eventData: {
				event_source: EVENT_SOURCE,
				event_external_id: String( odieId ),
				event_metadata: JSON.stringify( metadata ),
			},
		} ).catch( () => undefined );
	};

	return { sentTicket: getSentTicket( interaction ), isLoading, recordSentTicket };
}
