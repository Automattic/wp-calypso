import { __experimentalText as Text, Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { pause } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Link, Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useIntlLocale } from '../../../app/locale';
import { ButtonStack } from '../../../components/button-stack';
import { Callout } from '../../../components/callout';
import EmptyState from '../../../components/empty-state';
import { upsell } from '../../../components/icons';
import RouterLinkButton from '../../../components/router-link-button';
import { ThemedIllustration } from '../../../components/themed-illustration';
import { formatDate } from '../../../utils/datetime';
import { wpcomLink } from '../../../utils/link';
import SiteDeleteModal from '../../site-actions/components/site-delete-modal';
import { getPreviewLaunchUrl } from '../../utils/wow-funnel';
import illustrationDarkUrl from './paused-illustration-dark.svg';
import illustrationUrl from './paused-illustration.svg';
import type { Site } from '@automattic/api-core';

import './style.scss';

const RESUMABLE_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Prototype: the callout for a preview site that was paused because nobody edited it, shown on its
 * Overview and at its own address.
 */
export default function PausedPreviewOverview( {
	site,
	viewUrl,
}: {
	site: Site;
	viewUrl?: string;
} ) {
	const locale = useIntlLocale();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const isDesktop = useViewportMatch( 'medium' );
	const [ isDeleteModalOpen, setIsDeleteModalOpen ] = useState( false );
	const [ resumableUntil ] = useState( () => new Date( Date.now() + RESUMABLE_MS ) );

	const callout = (
		<Stack direction="column" gap="lg" className="paused-preview-overview">
			<Callout
				icon={ pause }
				title={ __( 'This preview is paused' ) }
				titleAs="h2"
				description={
					<>
						<Text variant="muted">
							{ __(
								'It hasn’t been edited in a while, so we paused it. Your content and design are safe.'
							) }
						</Text>
						<Text variant="muted">
							{ createInterpolateElement(
								__( 'Resume it for free or pick a plan by <date />. Otherwise, it’s deleted.' ),
								{
									date: (
										<strong>{ formatDate( resumableUntil, locale, { dateStyle: 'long' } ) }</strong>
									),
								}
							) }
						</Text>
					</>
				}
				image={ <ThemedIllustration light={ illustrationUrl } dark={ illustrationDarkUrl } /> }
				actions={
					<ButtonStack justify="flex-start" wrap>
						<Button
							size="compact"
							variant="primary"
							icon={ upsell }
							href={ getPreviewLaunchUrl( site ) }
						>
							{ __( 'Pick a plan' ) }
						</Button>
						<RouterLinkButton
							size="compact"
							variant="secondary"
							to={ `/sites/${ site.slug }` }
							search={ { preview: 'active' } }
							onClick={ () =>
								createSuccessNotice( __( 'Your preview is running again.' ), { type: 'snackbar' } )
							}
						>
							{ __( 'Resume' ) }
						</RouterLinkButton>
					</ButtonStack>
				}
			/>
			<Stack gap="md" align="center" justify="center">
				{ viewUrl && (
					<RouterLinkButton variant="link" to={ viewUrl } target="_blank">
						{ __( 'View site' ) }
					</RouterLinkButton>
				) }
				<Link openInNewTab href={ wpcomLink( `/export/${ site.slug }` ) }>
					{ __( 'Export your content' ) }
				</Link>
				<Button variant="link" isDestructive onClick={ () => setIsDeleteModalOpen( true ) }>
					{ __( 'Delete site' ) }
				</Button>
			</Stack>
			{ isDeleteModalOpen && (
				<SiteDeleteModal site={ site } onClose={ () => setIsDeleteModalOpen( false ) } />
			) }
		</Stack>
	);

	return viewUrl && isDesktop ? <EmptyState.Wrapper>{ callout }</EmptyState.Wrapper> : callout;
}
