import { getSupportDocLink } from './support-doc';
import type { HelpCenterEmbedHost, HelpCenterEmbedHostState } from './host';

/**
 * Lets a page's own code open the embedded Help Center as it opens one that runs on the page:
 * through the `automattic/help-center` store of `wp.data`.
 *
 * The store only has what a site may ask of the Help Center, which is to open it, a support doc
 * or the chat. Code that looks for another action falls back as it does without a Help Center.
 */

export const PAGE_STORE_NAME = 'automattic/help-center';

type PageState = { isShown: boolean };

/**
 * The parts of `wp.data` this uses. The page provides them: the host has no dependencies.
 */
export type HelpCenterPageData = {
	createReduxStore( name: string, config: object ): unknown;
	register( store: unknown ): void;
	select( name: string ): unknown;
	dispatch( name: string ): unknown;
};

export type HelpCenterPageStore = {
	/**
	 * Follows what the host shows, for code that asks whether the Help Center is open.
	 */
	setState( state: Pick< HelpCenterEmbedHostState, 'shown' > ): void;
};

export function registerHelpCenterPageStore(
	data: HelpCenterPageData | undefined,
	host: Pick< HelpCenterEmbedHost, 'open' | 'close' >
): HelpCenterPageStore | undefined {
	// Whatever registered the store first answers for it.
	if ( ! data?.createReduxStore || data.select( PAGE_STORE_NAME ) ) {
		return undefined;
	}

	data.register(
		data.createReduxStore( PAGE_STORE_NAME, {
			reducer: (
				state: PageState = { isShown: false },
				action: { type: string; shown?: boolean }
			) => ( action.type === 'RECEIVE_SHOWN' ? { isShown: !! action.shown } : state ),
			actions: {
				setShowHelpCenter: ( show: boolean ) => () => {
					if ( show ) {
						host.open();
					} else {
						host.close();
					}
				},
				setShowSupportDoc: ( link: string, postId?: number ) => () => {
					// The caller gave up its own link for this, so a doc the Help Center can't show still opens.
					if ( ! getSupportDocLink( link ) || ! host.open( { link, postId } ) ) {
						window.open( link, '_blank', 'noopener' );
					}
				},
				// A site can't write to support for the person, so the chat opens without the message.
				setNewMessagingChat: () => () => {
					host.open( { chat: true } );
				},
				receiveShown: ( shown: boolean ) => ( { type: 'RECEIVE_SHOWN', shown } ),
			},
			selectors: {
				isHelpCenterShown: ( state: PageState ) => state.isShown,
			},
		} )
	);

	const { receiveShown } = data.dispatch( PAGE_STORE_NAME ) as {
		receiveShown( shown: boolean ): void;
	};

	return {
		setState: ( { shown } ) => receiveShown( shown ),
	};
}
