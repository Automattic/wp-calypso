/**
 * Window events that tell code outside the React tree what the agent is doing.
 *
 * Hosts that render their own editing surface around the chat (Big Sky's easy
 * mode) cannot see from outside whether a turn is in flight, or when an ability
 * has finished writing. Easy mode holds its own navigation while the agent
 * works, shows what changed once the turn ends, and follows an ability that
 * moves the editor. A wp-admin screen cannot see that the agent saved something
 * from the backend.
 *
 * Same channel as `agents-manager-ready` and `agents-manager-conversation-changed`:
 * a window event, because the listeners are other bundles.
 */

/** A turn began: the user sent a message and the agent is working on it. */
export const AGENT_TURN_STARTED_EVENT = 'agents-manager-turn-started';

/** The turn finished or was aborted. */
export const AGENT_TURN_ENDED_EVENT = 'agents-manager-turn-ended';

/**
 * An ability ran to completion. Fired after it resolved (or threw), so anything
 * it wrote has landed by the time a listener hears about it.
 */
export const ABILITY_COMPLETED_EVENT = 'agents-manager-ability-completed';

/** What `ABILITY_COMPLETED_EVENT` carries in `detail`. */
export type AbilityCompletedDetail = {
	/** The ability name as it was invoked, in either form. */
	name: string;
	/** False when the ability answered `success: false` or threw. */
	ok: boolean;
};

/**
 * A reply arrived with the card that lists changes the agent saved from the
 * backend. Those writes never pass through the browser, so this is the only
 * word a page gets that what it shows may be out of date.
 */
export const SITE_CHANGED_EVENT = 'agents-manager-site-changed';

/** What `SITE_CHANGED_EVENT` carries in `detail`. */
export type SiteChangedDetail = {
	/** The ID of the card's surface, unique to the reply that carried it. */
	surfaceId: string;
};

/**
 * Broadcast one of the turn events.
 * @param eventName Which one.
 */
export function broadcastTurnEvent(
	eventName: typeof AGENT_TURN_STARTED_EVENT | typeof AGENT_TURN_ENDED_EVENT
): void {
	window.dispatchEvent( new CustomEvent( eventName ) );
}

/**
 * Broadcast that an ability has finished.
 * @param detail What finished, and how.
 */
export function broadcastAbilityCompleted( detail: AbilityCompletedDetail ): void {
	window.dispatchEvent( new CustomEvent( ABILITY_COMPLETED_EVENT, { detail } ) );
}

/**
 * Broadcast that the agent saved changes from the backend.
 * @param detail Which reply's card says so.
 */
export function broadcastSiteChanged( detail: SiteChangedDetail ): void {
	window.dispatchEvent( new CustomEvent( SITE_CHANGED_EVENT, { detail } ) );
}
