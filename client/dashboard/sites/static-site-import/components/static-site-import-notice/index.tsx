import { __ } from '@wordpress/i18n';
import { useHelpCenter } from '../../../../app/help-center';
import Notice, { NoticeActionButton } from '../../../../components/notice';
import type { StaticSiteImport } from '@automattic/api-queries';

/**
 * Tops the regular overview when the move can't go on. A finished move gets the migration completed notice.
 */
export function StaticSiteImportNotice( { siteImport }: { siteImport: StaticSiteImport } ) {
	const { setShowHelpCenter } = useHelpCenter();

	if ( siteImport.isRefused ) {
		return (
			<Notice
				variant="warning"
				title={ __( 'We can’t import this site' ) }
				actions={
					<NoticeActionButton variant="solid" onClick={ () => setShowHelpCenter( true ) }>
						{ __( 'Get help' ) }
					</NoticeActionButton>
				}
			>
				{ __( 'Its content isn’t allowed on WordPress.com.' ) }
			</Notice>
		);
	}

	if ( siteImport.status === 'stalled' ) {
		return (
			<Notice
				variant="warning"
				title={ __( 'Your move hasn’t started yet' ) }
				actions={
					<>
						<NoticeActionButton variant="solid" onClick={ siteImport.retry }>
							{ __( 'Try again' ) }
						</NoticeActionButton>
						<NoticeActionButton variant="outline" onClick={ () => setShowHelpCenter( true ) }>
							{ __( 'Contact us' ) }
						</NoticeActionButton>
					</>
				}
			>
				{ __( 'Something stopped it from starting. Nothing has changed on your current site.' ) }
			</Notice>
		);
	}

	if ( siteImport.status === 'unavailable' ) {
		return (
			<Notice variant="info" title={ __( 'We can’t show this move' ) }>
				{ __(
					'It may belong to another account. If you started it, make sure you’re logged in to that account.'
				) }
			</Notice>
		);
	}

	return null;
}
