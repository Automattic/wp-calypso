import CircularProgressBar from '@automattic/components/src/circular-progress-bar';
import { Link } from '@tanstack/react-router';
import {
	Button,
	__experimentalVStack as VStack,
	__experimentalHStack as HStack,
	__experimentalHeading as Heading,
	Icon,
} from '@wordpress/components';
import { isRTL, __ } from '@wordpress/i18n';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import clsx from 'clsx';
import { useId } from 'react';
import { useAnalytics } from '../../app/analytics';
import { Card, CardBody } from '../../components/card';
import { isOnboardingUrl, isRelativeUrl } from '../../utils/url';
import ComponentViewTracker from '../component-view-tracker';
import Divider from '../divider';
import { Text } from '../text';
import { TextBlur } from '../text-blur';
import { Truncate } from '../truncate';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import './style.scss';

export interface OverviewCardProps {
	icon?: ReactElement;
	title: string;
	heading?: ReactNode;
	description?: ReactNode;
	progress?: {
		value: number;
		max: number;
		label: string;
		ariaValueText?: string;
		variant?: ComponentProps< typeof CircularProgressBar >[ 'variant' ];
	};
	intent?: 'activate' | 'upsell' | 'success' | 'warning' | 'error';
	disabled?: boolean;
	isLoading?: boolean;

	/**
	 * Will open in the same tab if the link is relative, otherwise it will open in a new tab.
	 */
	link?: string;

	/**
	 * Will always open in a new tab.
	 */
	externalLink?: string;

	tracksId?: string;

	upsellFeatureId?: string;

	/**
	 * Extra properties for the card's impression and click events, for example an experiment
	 * variation. They cannot replace the card's own IDs.
	 */
	tracksProperties?: Record< string, string | number | boolean >;

	/** Set to false in apps outside the dashboard's TanStack Router, so relative links render as plain anchors. */
	shouldUseRouterLink?: boolean;

	bottom?: ReactNode;
	onClick?: () => void;
}

export default function OverviewCard( {
	icon,
	title,
	heading,
	description,
	progress,
	intent,
	disabled,
	isLoading,
	link,
	externalLink: externalLinkProp,
	tracksId,
	upsellFeatureId,
	tracksProperties,
	shouldUseRouterLink = true,
	bottom,
	onClick,
}: OverviewCardProps ) {
	const { recordTracksEvent } = useAnalytics();
	const descriptionId = useId();

	const renderHeading = () => {
		if ( ! heading ) {
			return <>&nbsp;</>;
		}
		// Headings are usually a single line, but the can carry arbitrarily long
		// user data — site names, domains, email addresses. Clamp to one line.
		if ( typeof heading === 'string' ) {
			return (
				<Truncate tooltip={ heading } numberOfLines={ 1 }>
					{ heading }
				</Truncate>
			);
		}
		return heading;
	};

	// Stepper/onboarding flows are not considered relative links because they can't be loaded by TanStack Router.
	const isOnboarding = link && isOnboardingUrl( link );
	const isRelativeLink = link && isRelativeUrl( link ) && ! isOnboarding;

	let relativeLink: string | undefined = undefined;
	let plainAnchorLink: string | undefined = undefined;
	let externalLink: string | undefined = undefined;

	if ( externalLinkProp ) {
		externalLink = externalLinkProp;
	} else if ( isOnboarding ) {
		plainAnchorLink = link;
	} else if ( isRelativeLink ) {
		if ( shouldUseRouterLink ) {
			relativeLink = link;
		} else {
			plainAnchorLink = link;
		}
	} else {
		externalLink = link;
	}

	const topContent = (
		<HStack
			className="dashboard-overview-card__content"
			justify="space-between"
			alignment="flex-start"
		>
			<VStack spacing={ 4 } style={ { flexGrow: 1 } }>
				<HStack justify="space-between">
					<HStack spacing={ 2 } alignment="center" expanded={ false }>
						{ icon && <Icon className="dashboard-overview-card__icon" icon={ icon } /> }
						<Text
							className="dashboard-overview-card__title"
							variant="muted"
							lineHeight="16px"
							size={ 11 }
							weight={ 500 }
							upperCase
						>
							{ title }
						</Text>
					</HStack>
					{ ( relativeLink || plainAnchorLink ) && ! progress && (
						<Icon
							className="dashboard-overview-card__link-icon"
							icon={ isRTL() ? chevronLeft : chevronRight }
						/>
					) }
					{ externalLink && ! progress && (
						<span
							className="dashboard-overview-card__link-icon components-external-link__icon"
							aria-label={
								/* translators: accessibility text */
								__( '(opens in a new tab)' )
							}
						>
							&#8599;
						</span>
					) }
				</HStack>
				<HStack justify="flex-start" alignment="baseline">
					<VStack spacing={ 2 }>
						<Heading
							level={ 2 }
							size={ 20 }
							variant={ disabled ? 'muted' : undefined }
							weight={ 500 }
						>
							<TextBlur isBlurred={ !! isLoading } length={ 10 }>
								{ renderHeading() }
							</TextBlur>
						</Heading>
						<Text
							id={ descriptionId }
							intent={ intent === 'warning' || intent === 'error' ? intent : undefined }
							variant={ intent === 'warning' || intent === 'error' ? undefined : 'muted' }
							lineHeight="16px"
							size={ 12 }
						>
							<TextBlur isBlurred={ !! isLoading } length={ 20 }>
								{ description }
							</TextBlur>
						</Text>
					</VStack>
				</HStack>
			</VStack>
			{ progress && (
				<CircularProgressBar
					ariaLabelledBy={ description ? descriptionId : undefined }
					ariaValueText={ progress.ariaValueText }
					currentStep={ progress.value }
					numberOfSteps={ progress.max }
					size={ 80 }
					strokeColor="var(--wp-admin-theme-color)"
					strokeWidth={ 1.5 }
					variant={ progress.variant }
					customText={
						<Text lineHeight="20px" size={ 15 } weight={ 500 }>
							{ progress.label }
						</Text>
					}
				/>
			) }
		</HStack>
	);

	const handleClick = () => {
		onClick?.();

		if ( tracksId ) {
			if ( intent === 'upsell' ) {
				recordTracksEvent( 'calypso_dashboard_upsell_click', {
					...tracksProperties,
					upsell_id: tracksId,
					upsell_feature_id: upsellFeatureId,
				} );
			} else {
				recordTracksEvent( 'calypso_dashboard_overview_card_click', {
					...tracksProperties,
					card_id: tracksId,
					intent,
				} );
			}
		}
	};

	const renderContent = () => {
		if ( relativeLink ) {
			return (
				<Link to={ relativeLink } className="dashboard-overview-card__link" onClick={ handleClick }>
					{ topContent }
				</Link>
			);
		}

		if ( plainAnchorLink ) {
			return (
				<a
					href={ plainAnchorLink }
					className="dashboard-overview-card__link"
					onClick={ handleClick }
				>
					{ topContent }
				</a>
			);
		}

		if ( externalLink ) {
			return (
				<a
					href={ externalLink }
					className="dashboard-overview-card__link"
					target="_blank"
					rel="external noreferrer noopener"
					onClick={ handleClick }
				>
					{ topContent }
				</a>
			);
		}

		if ( onClick ) {
			return (
				<Button
					className="dashboard-overview-card__link dashboard-overview-card__button"
					onClick={ handleClick }
				>
					{ topContent }
				</Button>
			);
		}

		return topContent;
	};

	return (
		<Card
			role="article"
			className={ clsx( 'dashboard-overview-card', {
				[ `dashboard-overview-card--${ intent }` ]: intent,
				'dashboard-overview-card--disabled': isLoading || disabled,
				'dashboard-overview-card--has-bottom': bottom,
				'dashboard-overview-card--has-progress': !! progress?.max,
			} ) }
		>
			<CardBody>
				{ tracksId &&
					( intent === 'upsell' ? (
						<ComponentViewTracker
							eventName="calypso_dashboard_upsell_impression"
							properties={ {
								...tracksProperties,
								upsell_id: tracksId,
								upsell_feature_id: upsellFeatureId,
							} }
						/>
					) : (
						<ComponentViewTracker
							eventName="calypso_dashboard_overview_card_impression"
							properties={ { ...tracksProperties, card_id: tracksId, intent } }
						/>
					) ) }
				{ renderContent() }
				{ bottom && (
					<>
						<Divider style={ { color: 'var(--dashboard-header__divider-color)' } } />
						<VStack
							className="dashboard-overview-card__content"
							spacing={ 2 }
							justify="flex-start"
							style={ { flexGrow: 1 } }
						>
							{ bottom }
						</VStack>
					</>
				) }
			</CardBody>
		</Card>
	);
}
