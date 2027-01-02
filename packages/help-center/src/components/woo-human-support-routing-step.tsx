import { useOdieAssistantContext } from '@automattic/odie-client';
import { ThinkingPlaceholder } from '@automattic/odie-client/src/components/message/thinking-placeholder';
import { useZendeskMessagingAvailability } from '@automattic/zendesk-client';
import { useMutation } from '@tanstack/react-query';
import { Button, ExternalLink, SelectControl, Spinner, TextControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from 'react';
import { useHelpCenterContext } from '../contexts/HelpCenterContext';
import { useWooHandoff } from '../data/use-woo-handoff';
import { useWooSentTicket } from '../data/use-woo-sent-ticket';
import { getWooTicketErrorMessage, sendWooTicket } from '../data/woo-ticket';
import { useHelpCenterTracksEvent } from '../hooks/use-help-center-tracks-event';
import {
	getWooChatValues,
	getWooRoutingInput,
	isProductAsked,
	isStoreAsked,
	isStoreRequired,
} from '../human-routing/woo-handoff';
import {
	getWooHumanSupportRoute,
	getWooHumanSupportRouteFromFlags,
} from '../human-routing/woo-human-routing';
import { getWooTicketPlan, withPastedSsr } from '../human-routing/woo-ticket';
import {
	WOO_CONTACT_URL,
	WooHumanSupportRouteOutcome,
	WooHumanSupportTicket,
	WooHumanSupportTicketSent,
} from './woo-human-support-route-outcome';
import type { WooHumanSupportOutcome, WooTicketStatus } from './woo-human-support-route-outcome';
import type { HumanRoutingDecision, HumanSupportQuestionType } from '../human-routing/types';
import type { WooChatFallback, WooTicketPlan } from '../human-routing/woo-ticket';
import type { HumanSupportRouting, HumanSupportRoutingStepProps } from '@automattic/odie-client';
import './woo-human-support-routing-step.scss';

const ANOTHER_SITE = 'another-site';
// For a product that isn't in the merchant's list. It matches none of their products, so the request
// is filed as one without a product. It's routed like Presales, so a merchant who couldn't renew a
// license, for example, gets a ticket rather than the forums.
const ANOTHER_PRODUCT = 'another-product';
const WOO_DOCS_URL = 'https://woocommerce.com/documentation/';

const getQuestionOptions = ( isVendor: boolean ) => [
	{ value: 'technical-support', label: __( 'Technical support', __i18n_text_domain__ ) },
	{ value: 'pre-sales', label: __( 'Presales', __i18n_text_domain__ ) },
	{ value: 'start-scale-store', label: __( 'Start or scale a store', __i18n_text_domain__ ) },
	{ value: 'account', label: __( 'Manage my WooCommerce.com account', __i18n_text_domain__ ) },
	...( isVendor
		? [ { value: 'marketplace-vendor', label: __( 'Marketplace Vendors', __i18n_text_domain__ ) } ]
		: [] ),
];

/**
 * Asks a WooCommerce.com merchant what they need before a request for a human goes anywhere,
 * then picks the route with the who-gets-a-human table (WOOPUBR-2400). When the bot's flags
 * already decide the route (account recovery, an unknown charge), it asks nothing. Opened from a
 * product page, it starts with Technical support and that product.
 */
export function WooHumanSupportRoutingStep( {
	request,
	startChat,
	dismiss,
	setInputHint,
}: HumanSupportRoutingStepProps ) {
	const { productSlug: pageProductSlug } = useHelpCenterContext();
	const { data: handoff, isPending } = useWooHandoff();
	const { data: messagingAvailability } = useZendeskMessagingAvailability( 'woo_messaging' );
	const wooHandoff = handoff?.merchant ?? null;
	const recordTracksEvent = useHelpCenterTracksEvent();
	const { chat, isChatLoaded } = useOdieAssistantContext();
	const { sentTicket, isLoading: isLoadingSentTicket, recordSentTicket } = useWooSentTicket();
	const [ ticket, setTicket ] = useState< {
		plan: WooTicketPlan;
		rowId: number;
		/** Set when the product's vendor gets the ticket, which the merchant confirms first. */
		vendorName: string | null;
		isConfirmed: boolean;
	} | null >( null );
	const {
		mutate: sendTicket,
		status: sendStatus,
		error: sendError,
	} = useMutation( {
		mutationFn: ( { plan }: { plan: WooTicketPlan; rowId: number; vendorName: string | null } ) =>
			sendWooTicket( plan ),
		onSuccess: ( { ssrRefreshed }, { plan, rowId, vendorName } ) => {
			recordTracksEvent( 'calypso_helpcenter_human_support_ticket_created', {
				row_id: rowId,
				help_category: plan.request.helpCategory,
				ssr_refreshed: ssrRefreshed,
			} );
			recordSentTicket( chat.odieId, vendorName );
		},
		onError: ( _error, { plan, rowId, vendorName } ) => {
			recordTracksEvent( 'calypso_helpcenter_human_support_ticket_failed', {
				row_id: rowId,
				help_category: plan.request.helpCategory,
			} );
			// Back to the vendor question, which shows why, so the merchant can fix a report WooCommerce.com
			// couldn't read rather than send it again as it is.
			if ( vendorName ) {
				setTicket( ( current ) => current && { ...current, isConfirmed: false } );
			}
		},
	} );
	const [ pastedSsr, setPastedSsr ] = useState( '' );
	const [ isSiteOffline, setIsSiteOffline ] = useState( false );
	const [ pickedQuestion, setQuestion ] = useState< HumanSupportQuestionType | null >( null );
	const [ productSlug, setProductSlug ] = useState< string | null >( null );
	const [ storeChoice, setStoreChoice ] = useState< string | null >( null );
	const [ otherStoreUrl, setOtherStoreUrl ] = useState( '' );
	const [ outcome, setOutcome ] = useState< WooHumanSupportOutcome | null >( null );
	// A second click before the step closes would start a second chat.
	const hasContinuedRef = useRef( false );
	const hasPrefilledRef = useRef( false );
	// No answer would change these routes, so the questions are skipped.
	const flagsDecision = getWooHumanSupportRouteFromFlags( request.flags );
	const isSupportBlocked = !! handoff?.isSupportBlocked;
	const isChatOff = !! wooHandoff?.isChatOff;
	// Unknown when the check fails or hasn't answered yet, and then the chat starts as before.
	const isHeOnline = messagingAvailability?.is_available ?? null;
	let chatFallback: WooChatFallback | null = null;
	if ( isChatOff ) {
		chatFallback = 'chat-off';
	} else if ( isHeOnline === false ) {
		chatFallback = 'no-he-online';
	}
	// The support form takes only account requests until the merchant confirms their email address,
	// so the step says so up front instead of asking.
	const isEmailUnverified = wooHandoff?.isEmailVerified === false;
	const question = isEmailUnverified ? 'account' : pickedQuestion;

	const stores = wooHandoff?.connectedStores ?? [];
	const products = wooHandoff?.supportedProducts ?? [];
	const product = products.find( ( { slug } ) => slug === productSlug ) ?? null;

	const showProduct = isProductAsked( question ) && products.length > 0;
	const storeIsAsked = isStoreAsked( question, product );
	// With one connected store, use it without asking.
	const onlyStore = stores.length === 1 ? stores[ 0 ] : null;
	const showStorePicker = storeIsAsked && ! onlyStore && stores.length > 0;
	const showOtherStore =
		storeIsAsked && ! onlyStore && ( stores.length === 0 || storeChoice === ANOTHER_SITE );

	let storeUrl: string | null = null;
	if ( onlyStore && storeIsAsked ) {
		storeUrl = onlyStore.url;
	} else if ( showOtherStore ) {
		storeUrl = otherStoreUrl.trim() || null;
	} else if ( storeIsAsked ) {
		storeUrl = storeChoice;
	}

	const canContinue =
		! isPending &&
		! isLoadingSentTicket &&
		!! question &&
		( ! showProduct || !! productSlug ) &&
		( ! storeIsAsked || ! isStoreRequired( question ) || !! storeUrl );

	const continueTo = (
		{ route, rowId }: HumanRoutingDecision,
		answers: {
			question: HumanSupportQuestionType | null;
			product: string | null;
			hasStore: boolean;
		}
	) => {
		if ( hasContinuedRef.current ) {
			return;
		}
		hasContinuedRef.current = true;

		recordTracksEvent( 'calypso_helpcenter_human_support_routing_decided', {
			route,
			row_id: rowId,
			question: answers.question,
			product: answers.product,
			has_store: answers.hasStore,
			has_merchant_data: !! wooHandoff,
			is_emergency: request.flags.isEmergency,
			is_unknown_charge: request.flags.isUnknownCharge,
			is_chat_off: isChatOff,
			is_he_online: isHeOnline,
			created_from: request.createdFrom,
		} );

		if ( route === 'forums' || route === 'ai-reply-then-forums' ) {
			setOutcome( { route } );
			return;
		}

		if ( route === 'link-out' && product?.externalSupportUrl ) {
			setOutcome( { route, productName: product.name, url: product.externalSupportUrl } );
			return;
		}

		if ( route === 'email-form' ) {
			setOutcome( { route } );
			return;
		}

		// Anything that would start a chat files a ticket instead while chat is switched off or no HE is
		// online, including an externally supported product without a support link, or when the chat
		// can't start, for example with third-party cookies blocked.
		if ( route === 'ticket' || route === 'vendor-ticket' || chatFallback || ! isChatLoaded ) {
			const isTicketRoute = route === 'ticket' || route === 'vendor-ticket';
			let ticketChatFallback = chatFallback;
			if ( isTicketRoute ) {
				// Emergencies are tagged too, so HEs find them among the closure's tickets.
				ticketChatFallback = isChatOff && request.flags.isEmergency ? 'chat-off' : null;
			}
			const plan = getWooTicketPlan( {
				question: answers.question,
				product: showProduct ? product : null,
				store: stores.find( ( { url } ) => url === storeUrl ) ?? null,
				storeUrl,
				flags: request.flags,
				chat,
				hasMerchantData: !! wooHandoff,
				chatFallback: ticketChatFallback,
			} );
			const vendorName = route === 'vendor-ticket' ? ( product?.name ?? null ) : null;

			setTicket( { plan, rowId, vendorName, isConfirmed: ! vendorName } );
			if ( ! vendorName ) {
				sendTicket( { plan, rowId, vendorName } );
			}
			return;
		}

		startChat(
			getWooChatValues( {
				storeUrl,
				product: showProduct ? product : null,
				flags: request.flags,
			} )
		);
	};

	// The support form's block comes first, so wait for the merchant's details before going on, and
	// for the chat's earlier ticket, if any. Runs after every render; continueTo goes on only once.
	useEffect( () => {
		// The earlier ticket ends the step for good. A new chat drops the interaction, and with it the
		// ticket, before this step unmounts, and the step would otherwise send it again.
		if ( sentTicket ) {
			hasContinuedRef.current = true;
			return;
		}

		if ( flagsDecision && ! isPending && ! isLoadingSentTicket && ! isSupportBlocked ) {
			continueTo( flagsDecision, { question: null, product: null, hasStore: false } );
		}
	} );

	// On a product page, start with Technical support and that product once the merchant's details show
	// they have it. Only once, so the merchant can change both.
	useEffect( () => {
		if ( isPending || hasPrefilledRef.current ) {
			return;
		}
		hasPrefilledRef.current = true;

		if (
			pageProductSlug &&
			wooHandoff?.supportedProducts.some( ( { slug } ) => slug === pageProductSlug )
		) {
			setQuestion( 'technical-support' );
			setProductSlug( pageProductSlug );
		}
	}, [ isPending, pageProductSlug, wooHandoff ] );

	// The message box points to the questions while they're open, or to Continue when an unverified
	// email leaves none. Writing to the bot meanwhile keeps the request, so the merchant can go on.
	const isAskingQuestions =
		! isSupportBlocked && ! ticket && ! sentTicket && ! outcome && ! flagsDecision;
	useEffect( () => {
		if ( ! isAskingQuestions ) {
			return;
		}
		setInputHint(
			isEmailUnverified
				? __( 'Please click Continue above so your request can be forwarded', __i18n_text_domain__ )
				: __(
						'Please answer the questions above so your request can be forwarded',
						__i18n_text_domain__
					)
		);
		return () => setInputHint( null );
	}, [ isAskingQuestions, isEmailUnverified, setInputHint ] );

	const onContinue = () => {
		if ( ! canContinue ) {
			return;
		}

		const product = showProduct ? productSlug : null;
		const routingQuestion = product === ANOTHER_PRODUCT ? 'pre-sales' : question;
		continueTo(
			getWooHumanSupportRoute(
				getWooRoutingInput( {
					data: wooHandoff,
					flags: request.flags,
					answers: { question: routingQuestion, productSlug: product, storeUrl },
				} )
			),
			{ question, product, hasStore: !! storeUrl }
		);
	};

	// The support form turns these merchants away too, with the same message. It's the answer, so
	// there's no Done: that would put the chat's "connect me" buttons back for the same request.
	if ( isSupportBlocked ) {
		return (
			<div className="help-center-woo-routing-step">
				<p className="help-center-woo-routing-step__message">
					{ createInterpolateElement(
						__(
							'You no longer have access to our direct support channels. You can still review our <docs>documentation</docs> for details about how to use WooCommerce and its extensions on your site.',
							__i18n_text_domain__
						),
						{
							// @ts-expect-error Children must be passed to External link. This is done by createInterpolateElement, but the types don't see that.
							docs: <ExternalLink href={ WOO_DOCS_URL } />,
						}
					) }
				</p>
			</div>
		);
	}

	if ( ticket ) {
		let status: WooTicketStatus = 'sending';
		if ( ! ticket.isConfirmed ) {
			status = 'confirm';
		} else if ( sendStatus === 'success' ) {
			status = 'sent';
		} else if ( sendStatus === 'error' ) {
			status = 'failed';
		}

		// The chat's own waiting line, as when it requests a chat, rather than a card with a spinner.
		if ( status === 'sending' ) {
			return (
				<ThinkingPlaceholder content={ __( 'Sending your request…', __i18n_text_domain__ ) } />
			);
		}

		return (
			<div className="help-center-woo-routing-step">
				<WooHumanSupportTicket
					status={ status }
					vendorName={ ticket.vendorName }
					errorMessage={ sendStatus === 'error' ? getWooTicketErrorMessage( sendError ) : null }
					// A vendor's technical ticket needs the store's report, unless the bot flagged the site as down.
					pastedSsr={ ticket.vendorName && ticket.plan.request.isSsrUnavailable ? pastedSsr : null }
					onPastedSsrChange={ setPastedSsr }
					isSiteOffline={ isSiteOffline }
					onSiteOfflineChange={ setIsSiteOffline }
					// Sends after the vendor question, and again after a failure, refreshing the SSR again.
					onSend={ () => {
						setTicket( { ...ticket, isConfirmed: true } );
						sendTicket( {
							plan: withPastedSsr( ticket.plan, { pastedSsr, isSiteOffline } ),
							rowId: ticket.rowId,
							vendorName: ticket.vendorName,
						} );
					} }
					onCancel={ dismiss }
				/>
			</div>
		);
	}

	// The chat already sent a ticket, so a person has its request. Show that one instead of sending
	// another, which support would have to merge by hand.
	if ( sentTicket ) {
		return (
			<div className="help-center-woo-routing-step">
				<WooHumanSupportTicketSent vendorName={ sentTicket.vendorName } />
			</div>
		);
	}

	if ( outcome ) {
		return (
			<div className="help-center-woo-routing-step">
				<WooHumanSupportRouteOutcome outcome={ outcome } />
			</div>
		);
	}

	// The bot's flags pick the route without a question: wait on the merchant's details with the
	// chat's own line, which the chat repeats if the route turns out to be a chat.
	if ( flagsDecision ) {
		return (
			<ThinkingPlaceholder
				content={ __( 'Requesting human support', __i18n_text_domain__ ) + '…' }
			/>
		);
	}

	return (
		<div className="help-center-woo-routing-step">
			<h3 className="help-center-woo-routing-step__title">
				{ __( 'Before we connect you', __i18n_text_domain__ ) }
			</h3>
			{ ! isEmailUnverified && (
				<p className="help-center-woo-routing-step__intro">
					{ __(
						'Answer a few questions so we can get you to the right place.',
						__i18n_text_domain__
					) }
				</p>
			) }
			{ isPending ? (
				<Spinner className="help-center-woo-routing-step__spinner" />
			) : (
				<>
					{ isEmailUnverified ? (
						<p className="help-center-woo-routing-step__message">
							{ createInterpolateElement(
								__(
									"<strong>Please confirm your email address.</strong> We've sent you an email with a link. Didn't receive it? Check your spam folder, or resend it from the <a>support form</a>. Until then, we can only help with your WooCommerce.com account.",
									__i18n_text_domain__
								),
								{
									strong: <strong />,
									// @ts-expect-error Children must be passed to External link. This is done by createInterpolateElement, but the types don't see that.
									a: <ExternalLink href={ WOO_CONTACT_URL } />,
								}
							) }
						</p>
					) : (
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'What do you need help with?', __i18n_text_domain__ ) }
							value={ question ?? '' }
							options={ [
								{
									value: '',
									label: __( 'Select an option', __i18n_text_domain__ ),
									disabled: true,
								},
								...getQuestionOptions( !! wooHandoff?.isVendor ),
							] }
							onChange={ ( value ) => {
								setQuestion( ( value || null ) as HumanSupportQuestionType | null );
								setProductSlug( null );
							} }
						/>
					) }
					{ showProduct && (
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Product', __i18n_text_domain__ ) }
							value={ productSlug ?? '' }
							options={ [
								{
									value: '',
									label: __( 'Select a product', __i18n_text_domain__ ),
									disabled: true,
								},
								...products.map( ( { slug, name } ) => ( { value: slug, label: name } ) ),
								{ value: ANOTHER_PRODUCT, label: __( 'Another product', __i18n_text_domain__ ) },
							] }
							onChange={ ( value ) => setProductSlug( value || null ) }
						/>
					) }
					{ showStorePicker && (
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Store', __i18n_text_domain__ ) }
							value={ storeChoice ?? '' }
							options={ [
								{ value: '', label: __( 'Select a store', __i18n_text_domain__ ), disabled: true },
								...stores.map( ( { url, domain } ) => ( { value: url, label: domain } ) ),
								{ value: ANOTHER_SITE, label: __( 'Another site', __i18n_text_domain__ ) },
							] }
							onChange={ ( value ) => setStoreChoice( value || null ) }
						/>
					) }
					{ showOtherStore && (
						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Store address', __i18n_text_domain__ ) }
							placeholder="https://"
							value={ otherStoreUrl }
							onChange={ setOtherStoreUrl }
						/>
					) }
				</>
			) }
			<div className="help-center-woo-routing-step__actions">
				<Button __next40pxDefaultSize variant="tertiary" onClick={ dismiss }>
					{ __( 'Cancel', __i18n_text_domain__ ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					disabled={ ! canContinue }
					accessibleWhenDisabled
					onClick={ onContinue }
				>
					{ __( 'Continue', __i18n_text_domain__ ) }
				</Button>
			</div>
		</div>
	);
}

export const WOO_HUMAN_SUPPORT_ROUTING: HumanSupportRouting = {
	Step: WooHumanSupportRoutingStep,
};
