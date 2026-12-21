import { useHasEnTranslation } from '@automattic/i18n-utils';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useHelpCenter } from '../../../../app/help-center';
import { NoticeActionButton } from '../../../../components/notice';
import type { Purchase, Site, SiteTransferIssue } from '@automattic/api-core';

/**
 * Blockers whose message already tells the customer how to fix it themselves,
 * so they aren't offered a chat for them.
 */
const SELF_SERVE_BLOCKER_CODES = [ 'target_is_domain_only' ];

/**
 * Whether to offer a chat about the blockers: some of them need a person.
 */
export function shouldOfferSiteTransferHelp( blockers: SiteTransferIssue[] ): boolean {
	return blockers.some( ( blocker ) => ! SELF_SERVE_BLOCKER_CODES.includes( blocker.code ) );
}

/**
 * Shown with the chat button, so the customer knows what to expect from the chat.
 * Undefined until it is translated, since the button explains itself without it.
 */
export function useSiteTransferHelpText(): string | undefined {
	const hasEnTranslation = useHasEnTranslation();
	return hasEnTranslation(
		'We can’t move this automatically yet. Chat with us and we’ll look at options.'
	)
		? __( 'We can’t move this automatically yet. Chat with us and we’ll look at options.' )
		: undefined;
}

/**
 * Opens a chat with a Happiness Engineer about a move that can't happen,
 * prefilled with what they need to look at it. It doesn't promise the move:
 * support often can't make it either.
 */
export function SiteTransferHelpButton( {
	purchase,
	targetSite,
	blockers,
}: {
	purchase: Purchase;
	/**
	 * The site the purchase can't move to. Absent when it can't move to any site.
	 */
	targetSite?: Site;
	blockers: SiteTransferIssue[];
} ) {
	const { setNewMessagingChat } = useHelpCenter();
	const { recordTracksEvent } = useAnalytics();
	const hasEnTranslation = useHasEnTranslation();
	const codes = blockers.map( ( blocker ) => blocker.code );
	const sourceName = purchase.site_slug || purchase.domain;
	const targetName = targetSite ? targetSite.slug : 'another site';

	const onClick = () => {
		recordTracksEvent( 'calypso_purchases_site_transfer_help_click', {
			product_slug: purchase.product_slug,
			target_blog_id: targetSite?.ID,
			blocker_codes: codes.join( ',' ),
		} );

		// Not translated: it is read by support.
		setNewMessagingChat( {
			initialMessage: `I’d like to move my ${ purchase.product_name } (purchase ${ purchase.ID }) from ${ sourceName } to ${ targetName }, but it can’t be moved automatically (${ codes.join( ', ' ) }). Can I speak with a human?`,
			siteUrl: purchase.site_slug,
			siteId: String( purchase.blog_id ),
		} );
	};

	return (
		<NoticeActionButton variant="outline" onClick={ onClick }>
			{ hasEnTranslation( 'Chat with us' )
				? // translators: Button that opens a chat with support about a subscription that can't be moved to another site.
					__( 'Chat with us' )
				: __( 'Contact support' ) }
		</NoticeActionButton>
	);
}
