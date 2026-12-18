import { __ } from '@wordpress/i18n';
import { getAgentsManagerInlineData } from './get-agents-manager-inline-data';

export interface AgentIntro {
	heading: string;
	description: string;
	buttonLabel: string;
	/** Shown under the button: the terms of the introduction. */
	note: string;
	/** Sent as the user's first message when they press the button. */
	prompt: string;
	/** A longer video about the agent, linked under the note. */
	tourUrl?: string;
	/**
	 * Where the site upgrades to a plan with the agent. With it, the introduction is all the
	 * site gets: the chat has no input, and once the agent has replied it offers the upgrade.
	 */
	upgradeUrl?: string;
	upgradeDescription: string;
	upgradeLabel: string;
	upgradeNote: string;
}

function readText( value: unknown ): string | undefined {
	return typeof value === 'string' && value.trim() ? value : undefined;
}

function readUrl( value: unknown ): string | undefined {
	const text = readText( value );
	return text && /^https?:\/\//i.test( text ) ? text : undefined;
}

/**
 * The introduction the host asked for in `agentsManagerData.agentIntro`, with this
 * package's wording wherever the host sent none. Null when the host didn't ask.
 */
export function getAgentIntro(): AgentIntro | null {
	const data: unknown = getAgentsManagerInlineData()?.agentIntro;
	if ( ! data || typeof data !== 'object' ) {
		return null;
	}

	const fields = data as Record< string, unknown >;

	return {
		heading: readText( fields.heading ) ?? __( 'Meet the WordPress Agent', __i18n_text_domain__ ),
		description:
			readText( fields.description ) ??
			__(
				'It can look at your site and tell you what it would do next. After that, just ask: new colors, a different layout, a better headline.',
				__i18n_text_domain__
			),
		buttonLabel: readText( fields.buttonLabel ) ?? __( 'Meet the Agent', __i18n_text_domain__ ),
		note:
			readText( fields.note ) ??
			__(
				'The introduction is free. The Agent reads your site to prepare it and changes nothing.',
				__i18n_text_domain__
			),
		prompt:
			readText( fields.prompt ) ??
			__(
				'Introduce yourself, take a look at my site, and tell me what you can help me with.',
				__i18n_text_domain__
			),
		tourUrl: readUrl( fields.tourUrl ),
		upgradeUrl: readUrl( fields.upgradeUrl ),
		upgradeDescription:
			readText( fields.upgradeDescription ) ??
			__( 'Upgrade to keep working with the WordPress Agent.', __i18n_text_domain__ ),
		upgradeLabel:
			readText( fields.upgradeLabel ) ?? __( 'Upgrade to keep chatting', __i18n_text_domain__ ),
		upgradeNote:
			readText( fields.upgradeNote ) ??
			__(
				'Included in every paid plan, with a 14-day money-back guarantee.',
				__i18n_text_domain__
			),
	};
}
