import {
	siteByIdQuery,
	siteCorePluginActivateMutation,
	siteCorePluginInstallMutation,
	siteCorePluginsQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { WOOCOMMERCE_PLUGIN, WOOCOMMERCE_PLUGIN_SLUG } from '../../woopayments/constants';
import { PAYMENT_GATEWAYS, PAYMENT_GATEWAY_IDS } from '../utils/gateways';
import type { GatewaySiteSetup, PaymentGatewayId } from '../types';
import type { CorePlugin } from '@automattic/api-core';

// Payment Plugins for Stripe, the most used alternative to the official extension.
const THIRD_PARTY_STRIPE_PLUGIN_DIRECTORY = 'woo-stripe-payment/';

const isActive = ( plugins: CorePlugin[] | undefined, plugin: string ) =>
	!! plugins?.some( ( item ) => item.plugin === plugin && item.status === 'active' );

/** Installs and activates a gateway, and WooCommerce when the store lacks it. */
export function useGatewaySiteSetup( siteId: number, gateway: PaymentGatewayId ): GatewaySiteSetup {
	const { plugin, pluginSlug } = PAYMENT_GATEWAYS[ gateway ];
	const { data: site, isLoading: isLoadingSite } = useQuery( {
		...siteByIdQuery( siteId ),
		enabled: !! siteId,
	} );
	const { data: plugins, isLoading: isLoadingPlugins } = useQuery( {
		...siteCorePluginsQuery( siteId ),
		enabled: !! siteId,
	} );
	const { mutateAsync: installPlugin, isPending: isInstallingPlugin } = useMutation(
		siteCorePluginInstallMutation()
	);
	const { mutateAsync: activatePlugin, isPending: isActivatingPlugin } = useMutation(
		siteCorePluginActivateMutation()
	);

	const installAndActivate = useCallback( async () => {
		const ensureActive = async ( file: string, slug: string ) => {
			const installed = plugins?.find( ( item ) => item.plugin === file );
			if ( ! installed ) {
				// Installing also activates.
				await installPlugin( { siteId, slug } );
			} else if ( installed.status === 'inactive' ) {
				await activatePlugin( { siteId, plugin: file } );
			}
		};
		// The gateway needs WooCommerce, so that goes first.
		await ensureActive( WOOCOMMERCE_PLUGIN, WOOCOMMERCE_PLUGIN_SLUG );
		await ensureActive( plugin, pluginSlug );
	}, [ activatePlugin, installPlugin, plugin, pluginSlug, plugins, siteId ] );

	return {
		site,
		isLoading: isLoadingSite || isLoadingPlugins,
		isGatewayActive: isActive( plugins, plugin ),
		otherActiveGateways: PAYMENT_GATEWAY_IDS.filter(
			( id ) => id !== gateway && isActive( plugins, PAYMENT_GATEWAYS[ id ].plugin )
		),
		hasThirdPartyStripePlugin: !! plugins?.some(
			( item ) =>
				item.plugin.startsWith( THIRD_PARTY_STRIPE_PLUGIN_DIRECTORY ) && item.status === 'active'
		),
		installAndActivate,
		isInstalling: isInstallingPlugin || isActivatingPlugin,
	};
}
