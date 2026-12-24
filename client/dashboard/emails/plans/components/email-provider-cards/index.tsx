import { useNavigate } from '@tanstack/react-router';
import { Button, Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { wordpress } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Heading } from '../../../../components/heading';
import { PriceDisplay } from '../../../../components/price-display';
import { Text } from '../../../../components/text';
import GoogleLogo from '../../../../images/google-logo.svg';
import { IntervalLength, MailboxProvider } from '../../../types';
import poweredByTitanLogo from '../../images/powered-by-titan-caps.svg';
import { getTrialMonths } from '../../utils/get-trial-months';
import type { Product } from '@automattic/api-core';

import './style.scss';

export interface EmailProviderOffer {
	product?: Product;
	hasFreeTrial: boolean;
	available: boolean;
}

/**
 * A card per provider, side by side, for when Professional Email has a single
 * plan rather than a grid of tiers.
 */
export function EmailProviderCards( {
	domainName,
	interval,
	titan,
	google,
}: {
	domainName: string;
	interval: IntervalLength;
	titan: EmailProviderOffer;
	google: EmailProviderOffer;
} ) {
	const navigate = useNavigate();

	const providers = {
		[ MailboxProvider.Titan ]: {
			...titan,
			logo: wordpress,
			name: __( 'Professional Email' ),
			description: __(
				'Integrated email solution with powerful features. Manage your email and more on any device.'
			),
			action: __( 'Get Professional Email' ),
			features: [
				__( 'Send and receive from your custom domain' ),
				__( '30GB storage' ),
				__( 'Email, calendar, and contacts' ),
				__( '24/7 support via email' ),
			],
			poweredBy: {
				logo: poweredByTitanLogo,
				text: __( 'Powered by Titan' ),
			},
			trialMonths: getTrialMonths( titan.product ),
		},
		[ MailboxProvider.Google ]: {
			...google,
			logo: <img src={ GoogleLogo } alt="" />,
			name: __( 'Google Workspace' ),
			action: __( 'Get Google Workspace' ),
			description: __(
				'Business email with Gmail. Includes other collaboration and productivity tools from Google.'
			),
			features: [
				__( 'Send and receive from your custom domain' ),
				__( '30GB storage' ),
				__( 'Email, calendar, and contacts' ),
				__( 'Video calls, docs, spreadsheets, and more' ),
				__( 'Real-time collaboration' ),
				__( 'Store and share files in the cloud' ),
				__( '24/7 support via email' ),
			],
			poweredBy: null,
			trialMonths: getTrialMonths( google.product ),
		},
	};

	const hasFreeTrial = titan.hasFreeTrial || google.hasFreeTrial;

	return (
		<div className="email-providers">
			{ Object.entries( providers ).map( ( [ providerId, provider ] ) => (
				<Stack
					direction="column"
					gap="lg"
					className="email-provider"
					key={ `provider-${ providerId }` }
				>
					<Icon icon={ provider.logo } size={ 30 } className="email-provider-logo" />
					<Heading level={ 2 } variant="heading-2xl" className="email-provider-name">
						{ provider.name }
					</Heading>
					<Text>{ provider.description }</Text>
					<Stack
						direction="column"
						gap="sm"
						justify="flex-start"
						style={ { minHeight: hasFreeTrial ? '96px' : '76px' } }
					>
						{ provider.available ? (
							<>
								<Stack gap="sm" align="flex-end" justify="flex-start">
									<PriceDisplay
										price={ provider.hasFreeTrial ? 0 : ( provider.product?.cost ?? 0 ) }
										currency={ provider.product?.currency_code ?? 'USD' }
									/>
									{ provider.hasFreeTrial && (
										<PriceDisplay
											price={ provider.product?.cost ?? 0 }
											currency={ provider.product?.currency_code ?? 'USD' }
											discounted
										/>
									) }
								</Stack>
								<Text tone="muted">
									{ interval === IntervalLength.Annually
										? __( 'per year, per mailbox, excl. taxes.' )
										: __( 'per month, per mailbox, excl. taxes.' ) }
								</Text>
								{ provider.hasFreeTrial && (
									<div className="email-provider-trial">
										{ provider.trialMonths === 12
											? sprintf(
													/* translators: %d is the number of free trial months. */
													__( '%d month free trial' ),
													provider.trialMonths
												)
											: __( '3 month free trial' ) }
									</div>
								) }
							</>
						) : (
							<Text variant="heading-xl">{ __( 'Not available for this domain name' ) }</Text>
						) }
					</Stack>
					<Button
						className="email-provider-action"
						variant="primary"
						disabled={ ! provider.available }
						onClick={ () =>
							navigate( {
								to: '/emails/add-mailbox/$domain/$provider/$interval',
								params: {
									domain: domainName,
									provider: providerId,
									interval,
								},
							} )
						}
					>
						{ provider.action }
					</Button>
					<ul className="email-provider-features">
						{ provider.features.map( ( feature, featureIndex ) => (
							<li key={ `feature-${ providerId }-${ featureIndex }` }>{ feature }</li>
						) ) }
					</ul>
					{ provider.poweredBy && (
						<img
							className="email-provider-powered-by"
							src={ provider.poweredBy.logo }
							alt={ provider.poweredBy.text }
						/>
					) }
				</Stack>
			) ) }
		</div>
	);
}
