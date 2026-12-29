import { Spinner } from '@automattic/components';
import { useAddOnPurchaseStatus } from '@automattic/data-stores/src/add-ons';
import { Button, Notice } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import SupportButton from 'calypso/components/support-button';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { AddOnCardLayout, AddOnCardStatus } from 'calypso/sites/components/add-ons/add-ons-card';
import { useBundlePluginInstall } from '../hooks/use-bundle-plugin-install';
import type { PluginAddOnMeta } from '@automattic/data-stores';
import type { SiteId } from 'calypso/types';
import type { ReactNode } from 'react';

interface Props {
	addOnMeta: PluginAddOnMeta;
	siteId: SiteId;
	highlightFeatured: boolean;
}

const BundleAddOnCard = ( { addOnMeta, siteId, highlightFeatured }: Props ) => {
	const purchaseStatus = useAddOnPurchaseStatus( { selectedSiteId: siteId, addOnMeta } );
	const { state, install, error, hasTimedOut, hasTransferFailed, hasTransferTimedOut } =
		useBundlePluginInstall( siteId, addOnMeta.pluginSlug );

	const onInstall = () => {
		recordTracksEvent( 'calypso_add_ons_bundle_install_click', {
			plugin_slug: addOnMeta.pluginSlug,
		} );
		install();
	};

	let notice: ReactNode = null;
	if ( state === 'stuck' ) {
		notice = __(
			'Your site is taking longer than expected to get ready for this extension. Please contact support for help.'
		);
	} else if ( state === 'unknown' ) {
		notice = __( 'We could not load the plugins of your site. Reload the page to try again.' );
	} else if ( error ) {
		notice = error.message || __( 'The installation failed. Please try again.' );
	} else if ( hasTimedOut ) {
		notice = __( 'The installation is taking longer than expected. Check again in a few minutes.' );
	} else if ( hasTransferFailed ) {
		notice = __( 'We could not prepare your site for this extension. Please try again.' );
	} else if ( hasTransferTimedOut ) {
		notice = __( 'Your site is still being prepared. Check again in a few minutes.' );
	}

	return (
		<AddOnCardLayout
			addOnMeta={ addOnMeta }
			highlightFeatured={ highlightFeatured }
			billing={ __( 'Powered by WooCommerce' ) }
		>
			<div className="add-ons-card__bundle-footer">
				{ notice && [ 'not-installed', 'unknown', 'stuck' ].includes( state ) && (
					<Notice status="error" isDismissible={ false }>
						{ notice }
					</Notice>
				) }
				<div className="add-ons-card__bundle-footer-row">
					<AddOnCardStatus>
						{ state === 'installed' ? __( 'Installed' ) : purchaseStatus.text }
					</AddOnCardStatus>
					{ ( state === 'loading' || state === 'installing' ) && (
						<Spinner size={ 24 } className="spinner-button__spinner" />
					) }
					{ ( state === 'not-installed' || state === 'blocked' ) && (
						<Button variant="primary" onClick={ onInstall } disabled={ state === 'blocked' }>
							{ __( 'Install' ) }
						</Button>
					) }
					{ state === 'stuck' && <SupportButton isLink={ false } skipToContactOptions /> }
				</div>
			</div>
		</AddOnCardLayout>
	);
};

export default BundleAddOnCard;
