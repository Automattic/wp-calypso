import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { BigSkyLogo, SummaryButton } from '@automattic/components';
import { englishLocales, useHasEnTranslation, useIsEnglishLocale } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useQuery as useDataQuery } from '@tanstack/react-query';
import {
	__experimentalVStack as VStack,
	__experimentalHStack as HStack,
	Button,
	Icon,
	TextareaControl,
} from '@wordpress/components';
import { arrowUp, comment, layout } from '@wordpress/icons';
import i18n, { useTranslate } from 'i18n-calypso';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { WOO_HOSTING_SOLUTIONS_REF } from 'calypso/landing/stepper/constants';
import {
	planBuildsStoreOnBuildWow,
	planSupportsBuildWow,
} from 'calypso/landing/stepper/utils/build-wow-plans';
import { getSiteSetupDestination } from 'calypso/lib/ai-launchpad';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { getSignupCompleteSlug } from 'calypso/signup/storageUtils';
import { useSelector } from 'calypso/state';
import { getCurrentUserLocale } from 'calypso/state/current-user/selectors';
import { usePlanCartItem } from '../../../../hooks/use-plan-cart-item';
import { useQuery } from '../../../../hooks/use-query';
import { useSiteQuery } from '../../../../hooks/use-site';
import { useSiteData } from '../../../../hooks/use-site-data';
import { usePurchasePlanNotification } from '../../hooks/use-purchase-plan-notification';
import type { Step as StepType } from '../../types';
import type { BuildWowGraph } from 'calypso/landing/stepper/utils/build-wow';

import './style.scss';

const CHATGPT_LOGO_URL =
	'https://s2.wp.com/wp-content/themes/a8c/jetpack-2026/assets/home/agents/chatgpt.svg';

const SetupYourSiteAIStep: StepType = ( { navigation } ) => {
	const { site, siteSlug, siteId } = useSiteData();
	const { isLoading: isLoadingSite } = useSiteQuery();
	const translate = useTranslate();
	const ref = useQuery().get( 'ref' );

	// After checkout the `post-checkout-onboarding` step flags the site for a
	// "plan is now active" toast; consume it here since this is where the user
	// lands post-purchase.
	usePurchasePlanNotification( siteId, site?.plan?.product_slug );
	const showPromptInput = ref === WOO_HOSTING_SOLUTIONS_REF;
	const [ prompt, setPrompt ] = useState( '' );
	// Prefer the cart item (what was just bought) over site.plan, which can be
	// stale before the plan assignment syncs. The cart item persists across runs,
	// so only trust it when the checkout it came from was for this site.
	const planCartItem = usePlanCartItem();
	const boughtPlanSlug =
		getSignupCompleteSlug() === siteSlug ? planCartItem?.product_slug : undefined;
	// The build-wow destination lives in the ai-site-builder-spec flow, which bounces
	// to plain onboarding without the site-spec feature; the card falls back to the
	// legacy builder there.
	const planSlug = boughtPlanSlug ?? site?.plan?.product_slug;
	// With no plan yet the custom design card would open the legacy builder, so it waits.
	const isPlanPending = ! planSlug && isLoadingSite;
	const offerBuildWow =
		config.isEnabled( 'site-spec' ) &&
		( planSupportsBuildWow( planSlug ) || planBuildsStoreOnBuildWow( planSlug ) );
	// Staging and development only, for Automatticians: a build on the blocks-first
	// graph, to compare it with the DSL build the main card runs.
	const canOfferBuildWowBlocksFirst =
		offerBuildWow && config.isEnabled( 'site-spec/build-wow-blocks-first' );
	const { data: isAutomattician = false } = useDataQuery( {
		...isAutomatticianQuery(),
		enabled: canOfferBuildWowBlocksFirst,
	} );
	const offerBuildWowBlocksFirst = canOfferBuildWowBlocksFirst && isAutomattician;

	const isAiToolEligible =
		config.isEnabled( 'onboarding/setup-your-site-ai-tool' ) && ! showPromptInput;
	const hasEnTranslation = useHasEnTranslation();
	// English only until the Site Setup screen the card opens is ready in other languages.
	const isEnglishLocale = useIsEnglishLocale();
	const buyerLocale = useSelector( getCurrentUserLocale );
	// Only once the card's description and the custom design card's new title are translated,
	// so two cards never both read "Build with AI".
	const canOfferAiTool =
		isAiToolEligible &&
		englishLocales.includes( buyerLocale ?? '' ) &&
		isEnglishLocale &&
		hasEnTranslation( 'Create a custom design' ) &&
		hasEnTranslation( 'Connect ChatGPT or Claude and build your site by chatting.' );
	// Only on sites with an active AI Launchpad.
	const offerAiTool =
		canOfferAiTool &&
		!! getSiteSetupDestination(
			site?.options,
			site?.options?.admin_url ?? `https://${ siteSlug }/wp-admin/`
		);
	const [ isAiToolLogoBroken, setIsAiToolLogoBroken ] = useState( false );

	// One choice per visit: submitting navigates away, so the controls disable and
	// later clicks are ignored. The ref covers clicks landing before the re-render.
	const isSubmittingRef = useRef( false );
	const [ isSubmitting, setIsSubmitting ] = useState( false );

	// A submit leaves the page, so Back can restore it from bfcache with the
	// controls still disabled; re-enable them on that restore.
	useEffect( () => {
		const onPageShow = ( event: PageTransitionEvent ) => {
			if ( event.persisted ) {
				isSubmittingRef.current = false;
				setIsSubmitting( false );
			}
		};
		window.addEventListener( 'pageshow', onPageShow );
		return () => window.removeEventListener( 'pageshow', onPageShow );
	}, [] );

	const claimSubmit = () => {
		if ( isSubmittingRef.current ) {
			return false;
		}
		isSubmittingRef.current = true;
		setIsSubmitting( true );
		return true;
	};

	const submitBuildWithAI = ( trimmedPrompt?: string ) => {
		recordTracksEvent( 'calypso_onboarding_setup_your_site_with_ai_selection', {
			selection: 'build-with-ai',
			has_prompt: Boolean( trimmedPrompt ),
			...( ref ? { ref } : {} ),
		} );

		navigation.submit( {
			setupChoice: 'build-with-ai',
			siteSlug,
			siteId,
			prompt: trimmedPrompt || undefined,
		} );
	};

	const submitGenerateTheme = ( graph: BuildWowGraph ) => {
		recordTracksEvent( 'calypso_onboarding_setup_your_site_with_ai_selection', {
			selection: 'generate-theme',
			graph,
			...( ref ? { ref } : {} ),
		} );

		navigation.submit( {
			setupChoice: 'generate-theme',
			siteSlug,
			siteId,
			graph,
			...( planBuildsStoreOnBuildWow( planSlug ) ? { buildsStore: true } : {} ),
		} );
	};

	// The Woo hosting-solutions prompt form always stays on the legacy builder:
	// only that path runs the store spec interview (store type, address for tax
	// and shipping) and a WooCommerce-aware build.
	const handleBuildWithAISubmit = ( event: FormEvent ) => {
		event.preventDefault();
		if ( ! claimSubmit() ) {
			return;
		}
		submitBuildWithAI( prompt.trim() );
	};

	const handleBlankSite = () => {
		if ( ! claimSubmit() ) {
			return;
		}
		recordTracksEvent( 'calypso_onboarding_setup_your_site_with_ai_selection', {
			selection: 'blank-site',
			...( ref ? { ref } : {} ),
		} );

		navigation.submit( {
			setupChoice: 'blank-site',
			siteSlug,
		} );
	};

	const handleCustomDesignClick = () => {
		if ( ! claimSubmit() ) {
			return;
		}

		if ( offerBuildWow ) {
			submitGenerateTheme( 'dsl' );
			return;
		}

		submitBuildWithAI();
	};

	const handleAiToolClick = () => {
		if ( ! claimSubmit() ) {
			return;
		}
		recordTracksEvent( 'calypso_onboarding_setup_your_site_with_ai_selection', {
			selection: 'ai-tool',
			...( ref ? { ref } : {} ),
		} );

		navigation.submit( {
			setupChoice: 'ai-tool',
			siteSlug,
		} );
	};

	const handleCustomDesignBlocksFirstClick = () => {
		if ( ! claimSubmit() ) {
			return;
		}
		submitGenerateTheme( 'blocks-first' );
	};

	const buildWithAIPromptCard = (
		<form className="setup-your-site-ai-step__build-with-ai" onSubmit={ handleBuildWithAISubmit }>
			<HStack
				alignment="left"
				spacing={ 2 }
				className="setup-your-site-ai-step__build-with-ai-header"
			>
				<span className="setup-your-site-ai-step__build-with-ai-decoration">
					<BigSkyLogo.CentralLogo heartless />
				</span>
				<span className="setup-your-site-ai-step__build-with-ai-title">
					{ translate( 'Build with AI' ) }
				</span>
			</HStack>
			<div className="setup-your-site-ai-step__prompt-area">
				<p className="setup-your-site-ai-step__prompt-description">
					{ translate(
						'Describe what you want to sell or offer, and the kind of store you want to create. We’ll use this to design your store — whether you take bookings, sell products, or both.'
					) }
				</p>
				<div className="setup-your-site-ai-step__prompt-input">
					<TextareaControl
						label={ translate( 'Describe your store' ) }
						hideLabelFromVision
						placeholder={ translate( 'Take bookings for a hair salon…' ) }
						value={ prompt }
						onChange={ setPrompt }
						rows={ 3 }
					/>
					<Button
						type="submit"
						variant="primary"
						className="setup-your-site-ai-step__prompt-submit"
						label={ translate( 'Build with AI' ) }
						icon={ arrowUp }
						disabled={ ! prompt.trim() || isSubmitting }
						accessibleWhenDisabled
					/>
				</div>
			</div>
		</form>
	);

	const customDesignCard = (
		<SummaryButton
			title={ i18n.fixMe( {
				text: 'Create a custom design',
				newCopy: translate( 'Create a custom design' ),
				oldCopy: translate( 'Build with AI' ),
			} ) }
			description={ i18n.fixMe( {
				text: 'Describe your idea and the WordPress Agent builds it.',
				newCopy: translate( 'Describe your idea and the WordPress Agent builds it.' ),
				oldCopy: translate( 'Describe your idea and let AI help you refine your site.' ),
			} ) }
			decoration={ <BigSkyLogo.CentralLogo heartless /> }
			onClick={ handleCustomDesignClick }
			disabled={ isSubmitting || isPlanPending }
		/>
	);

	const aiToolCard = offerAiTool && (
		<SummaryButton
			title={ translate( 'Build with AI' ) }
			description={ translate( 'Connect ChatGPT or Claude and build your site by chatting.' ) }
			decoration={
				isAiToolLogoBroken ? (
					<Icon icon={ comment } />
				) : (
					<img src={ CHATGPT_LOGO_URL } alt="" onError={ () => setIsAiToolLogoBroken( true ) } />
				)
			}
			onClick={ handleAiToolClick }
			disabled={ isSubmitting }
		/>
	);

	const customDesignBlocksFirstCard = offerBuildWowBlocksFirst && (
		<SummaryButton
			title="Create a custom design (blocks-first)"
			description="Automatticians only: build the site on the blocks-first graph."
			decoration={ <BigSkyLogo.CentralLogo heartless /> }
			onClick={ handleCustomDesignBlocksFirstClick }
			disabled={ isSubmitting }
		/>
	);

	const startWithTemplateCard = (
		<SummaryButton
			title={ i18n.fixMe( {
				text: 'Start with a pre-made design',
				newCopy: translate( 'Start with a pre-made design' ),
				oldCopy: translate( 'Start with a template' ),
			} ) }
			description={ i18n.fixMe( {
				text: "We'll install a ready-to-edit theme for you.",
				newCopy: translate( "We'll install a ready-to-edit theme for you." ),
				oldCopy: translate( 'Get a simple, ready-to-go site to make your own.' ),
			} ) }
			decoration={ <Icon icon={ layout } /> }
			onClick={ handleBlankSite }
			disabled={ isSubmitting }
		/>
	);

	// Where the third card can show, the cards wait for the site that decides it, so nobody
	// picks one before the full set shows.
	const stepContent =
		canOfferAiTool && isLoadingSite ? null : (
			<VStack alignment="top" spacing={ 3 }>
				{ showPromptInput ? (
					<>
						{ buildWithAIPromptCard }
						{ startWithTemplateCard }
					</>
				) : (
					<>
						{ customDesignCard }
						{ startWithTemplateCard }
						{ aiToolCard }
						{ customDesignBlocksFirstCard }
					</>
				) }
			</VStack>
		);

	const areCardsShown = stepContent !== null;
	const hasRecordedViewRef = useRef( false );
	// Like Site Setup's own viewed event, this tells Data who actually saw the card.
	useEffect( () => {
		if ( ! isAiToolEligible || ! areCardsShown || hasRecordedViewRef.current ) {
			return;
		}
		hasRecordedViewRef.current = true;
		recordTracksEvent( 'calypso_onboarding_setup_your_site_with_ai_view', {
			ai_tool_shown: offerAiTool,
			...( ref ? { ref } : {} ),
		} );
	}, [ isAiToolEligible, areCardsShown, offerAiTool, ref ] );

	return (
		<Step.CenteredColumnLayout
			className="setup-your-site-ai-step"
			columnWidth={ 5 }
			verticalAlign="center"
			topBar={ <Step.TopBar /> }
			heading={
				<Step.Heading
					text={ i18n.fixMe( {
						text: 'Let’s design your site',
						newCopy: translate( 'Let’s design your site' ),
						oldCopy: translate( 'Set up your site' ),
					} ) }
					subText={ i18n.fixMe( {
						text: 'Choose how to begin — you can change it anytime.',
						newCopy: translate( 'Choose how to begin — you can change it anytime.' ),
						oldCopy: translate( "Whatever you're making, there's an easy way to get started." ),
					} ) }
				/>
			}
		>
			{ stepContent }
		</Step.CenteredColumnLayout>
	);
};

export default SetupYourSiteAIStep;
