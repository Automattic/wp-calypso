import type { HumanSupportFlags, Message } from '../types';

export const NO_HUMAN_SUPPORT_FLAGS: HumanSupportFlags = {
	isEmergency: false,
	emergencyType: null,
	routeToEmail: false,
	isUnknownCharge: false,
};

/** The flags the bot sent with a request for a human. */
export const getHumanSupportFlags = ( message?: Message ): HumanSupportFlags => {
	const flags = message?.context?.flags;

	return {
		isEmergency: !! flags?.is_emergency,
		emergencyType: flags?.emergency_type ?? null,
		routeToEmail: !! flags?.route_to_email,
		isUnknownCharge: !! flags?.is_unknown_charge,
	};
};

/** The flags of the latest bot message that asked for a human, for requests the user starts. */
export const getLatestHumanSupportFlags = ( messages: Message[] = [] ): HumanSupportFlags => {
	const message = messages.findLast( ( { context } ) => context?.flags?.forward_to_human_support );

	return message ? getHumanSupportFlags( message ) : NO_HUMAN_SUPPORT_FLAGS;
};

/**
 * Carries the bot's flags onto a message shown in place of its request for a human, such as the
 * existing-conversation prompt, so a request started from that message keeps them.
 */
export const withHumanSupportFlags = ( message: Message, botMessage: Message ): Message => {
	const { is_emergency, emergency_type, route_to_email, is_unknown_charge } =
		botMessage.context?.flags ?? {};

	return {
		...message,
		context: {
			site_id: null,
			...message.context,
			flags: {
				...message.context?.flags,
				...( is_emergency !== undefined && { is_emergency } ),
				...( emergency_type !== undefined && { emergency_type } ),
				...( route_to_email !== undefined && { route_to_email } ),
				...( is_unknown_charge !== undefined && { is_unknown_charge } ),
			},
		},
	};
};

/**
 * A request for a human with the given flags, for the user to start again. It renders like the
 * bot's own request does after a reload: the offer to continue with a person, and Get support.
 */
export const getHumanSupportOfferMessage = ( flags: HumanSupportFlags ): Message => ( {
	content: '',
	role: 'bot',
	type: 'message',
	context: {
		site_id: null,
		question_tags: { inquiry_type: 'request-for-human-support' },
		flags: {
			forward_to_human_support: true,
			is_emergency: flags.isEmergency,
			emergency_type: flags.emergencyType,
			route_to_email: flags.routeToEmail,
			is_unknown_charge: flags.isUnknownCharge,
		},
	},
} );
