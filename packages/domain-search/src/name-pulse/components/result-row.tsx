import { useIsMutating, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Tooltip, __experimentalText as Text } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf } from '@wordpress/i18n';
import { arrowRight, caution, cart as cartIcon, envelope, plus } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { DomainPriceRule } from '../../hooks/use-suggestion';
import { useDomainSearch } from '../../page/context';
import { DomainSearchTrademarkClaimsModal } from '../../ui';
import {
	formatNamePulsePrice,
	getNamePulsePriceRule,
	getNamePulseSalePrice,
	NamePulseDomainStatus,
	toNamePulseRealtimeVerdict,
	getNamePulseRenderTracksProps,
	toNamePulseTracksSuggestion,
	type NamePulseDomainResult,
	type NamePulseResultGroup,
} from '../helpers';
import { useNamePulseCartToggle } from '../hooks/use-name-pulse-cart-toggle';
import { useNamePulseLabelLimit } from '../hooks/use-name-pulse-label-limit';
import {
	getNamePulseRenderKey,
	recordNamePulseRender,
	useNamePulseResultSet,
} from '../hooks/use-name-pulse-result-set';
import { setNamePulseVerdict } from '../hooks/use-name-pulse-verdicts';
import { NamePulsePolicyNoticeDialog } from './policy-notice-dialog';
import { NamePulsePremiumBadge } from './premium-badge';

export type NamePulseResultRowVariant = 'row' | 'card';

interface NamePulseResultRowProps {
	result: NamePulseDomainResult;
	group: NamePulseResultGroup;
	position: number;
	variant?: NamePulseResultRowVariant;
}

const Price = ( {
	result,
	variant,
	priceRule,
}: {
	result: NamePulseDomainResult;
	variant: NamePulseResultRowVariant;
	priceRule: DomainPriceRule;
} ) => {
	const { __ } = useI18n();
	const { cost, raw_price: rawPrice, currency_code: currencyCode } = result;
	const yearlyPrice =
		typeof rawPrice === 'number' && currencyCode
			? formatNamePulsePrice( rawPrice, currencyCode )
			: cost;

	if ( ! yearlyPrice ) {
		return null;
	}

	const isFreeForFirstYear = priceRule === DomainPriceRule.FREE_FOR_FIRST_YEAR && !! currencyCode;
	const salePrice = isFreeForFirstYear
		? formatNamePulsePrice( 0, currencyCode )
		: getNamePulseSalePrice( result );
	const isSale = !! salePrice;
	let renewal: ReactNode = null;

	if ( isFreeForFirstYear && result.renew_cost ) {
		renewal = createInterpolateElement(
			sprintf(
				// translators: %(price)s is the price of the domain.
				__( 'For first year. <span>%(price)s/year renewal.</span>' ),
				{ price: result.renew_cost }
			),
			{ span: <span className="name-pulse-row__renewal-price" /> }
		);
	} else if ( isSale && ! isFreeForFirstYear ) {
		renewal = sprintf(
			// translators: %(price)s is the domain renewal price.
			__( '%(price)s/year renewal' ),
			{ price: yearlyPrice }
		);
	}

	// A card has room for the whole offer on one line: the regular price struck
	// through, the sale price, and the renewal price after it.
	if ( variant === 'card' ) {
		return (
			<span className="name-pulse-row__price name-pulse-row__price--card">
				{ isSale && (
					<Text as="s" size={ 18 } lineHeight="26px" variant="muted">
						{ yearlyPrice }
					</Text>
				) }
				<Text
					size={ 18 }
					lineHeight="26px"
					color={ isSale ? 'var( --domain-search-promotional-price-color )' : undefined }
				>
					{ salePrice ?? yearlyPrice }
				</Text>
				{ ! isFreeForFirstYear && (
					<Text size={ 11 } lineHeight="20px">
						{ isSale ? __( '/first year' ) : __( '/year' ) }
					</Text>
				) }
				{ renewal && (
					<Text size={ 11 } lineHeight="20px" variant="muted">
						{ renewal }
					</Text>
				) }
			</span>
		);
	}

	return (
		<span className={ clsx( 'name-pulse-row__price', isSale && 'name-pulse-row__price--sale' ) }>
			<span className="name-pulse-row__price-line">
				{ isFreeForFirstYear && (
					<Text as="s" variant="muted" className="name-pulse-row__regular-price">
						{ yearlyPrice }
					</Text>
				) }
				<Text
					weight={ 600 }
					color={ isSale ? 'var( --domain-search-promotional-price-color )' : undefined }
				>
					{ salePrice ?? yearlyPrice }
				</Text>
				{ ! isFreeForFirstYear && (
					<Text size={ 12 } variant="muted">
						{ isSale ? __( '/first year' ) : __( '/year' ) }
					</Text>
				) }
			</span>
			{ renewal && (
				<Text size={ 12 } variant="muted">
					{ renewal }
				</Text>
			) }
		</span>
	);
};

export const NamePulseResultRow = ( {
	result,
	group,
	position,
	variant = 'row',
}: NamePulseResultRowProps ) => {
	const { __ } = useI18n();
	const { queries, events, config } = useDomainSearch();
	const resultSet = useNamePulseResultSet();
	const queryClient = useQueryClient();
	// Below wide desktop the row is too narrow to truncate without losing most of
	// the name, so the name wraps onto a second line instead.
	const wrapName = useViewportMatch( 'large', '<' );

	const { domain_name: domainName, suffix, source } = result;
	const label = suffix ? domainName.slice( 0, -( suffix.length + 1 ) ) : domainName;

	// The bulk check prices a premium name at its TLD's standard rate, so the row
	// asks for a per-domain check rather than quoting a price we cannot honor.
	// Suggestions are priced by the registry already, so they render straight away.
	const needsPremiumPrice =
		result.status === NamePulseDomainStatus.AVAILABLE &&
		!! result.is_premium &&
		! result.is_realtime &&
		source === 'exact';

	// The key is shared with the pre-cart check and the typed-domain notice, so
	// clicking the row afterwards costs no second request, and even while disabled
	// the query reports whatever verdict those two already fetched for the name.
	const { data: realtimeAvailability, isError: isPremiumPriceError } = useQuery( {
		...queries.domainAvailability( domainName ),
		enabled: needsPremiumPrice,
	} );

	const realtimeVerdict = useMemo(
		() => ( realtimeAvailability ? toNamePulseRealtimeVerdict( realtimeAvailability ) : undefined ),
		[ realtimeAvailability ]
	);

	// Every other row listing this name reads the verdict from the shared cache.
	useEffect( () => {
		if ( realtimeVerdict ) {
			setNamePulseVerdict( queryClient, domainName, realtimeVerdict );
		}
	}, [ realtimeVerdict, domainName, queryClient ] );

	const row = realtimeVerdict ? { ...result, ...realtimeVerdict } : result;
	const { status, is_premium: isPremium } = row;
	const priceRule = getNamePulsePriceRule( row, config.priceRules );

	const isWaiting = status === NamePulseDomainStatus.WAITING;
	const isUnknown = status === NamePulseDomainStatus.UNKNOWN;
	const isAvailable = status === NamePulseDomainStatus.AVAILABLE;
	const isUnavailable = ! isWaiting && ! isUnknown && ! isAvailable;
	const renderKey = getNamePulseRenderKey( group, domainName );
	const getRendered = () => resultSet?.rendered.get( renderKey );
	// A failed check leaves the row on its badge alone: no price, and no skeleton
	// waiting for one that is not coming.
	const isPremiumPriceMissing = needsPremiumPrice && ! realtimeVerdict;
	const showPremiumBadge = isAvailable && isPremium;
	// Bought through support rather than online, as on the classic page.
	const isRestrictedPremium = isAvailable && !! row.is_price_limit_exceeded;
	// TLDs with special requirements are rarely registered, so the requirements
	// stay off the row and are confirmed in a dialog before the name goes to the cart.
	const {
		inCart,
		isPending,
		error,
		toggleCart,
		trademarkClaimsNoticeInfo,
		acceptTrademarkClaim,
		closeTrademarkClaims,
		policyNotice,
		isPolicyNoticeOpen,
		confirmPolicyNotice,
		closePolicyNotice,
	} = useNamePulseCartToggle( row, position, getRendered, row.policy_notices );
	const isMutating = !! useIsMutating();
	const supportRef = useRef< HTMLAnchorElement >( null );
	// Set when the reader adds the name: the pre-cart check can then find it
	// restricted and swap the focused cart button for the support link. A flag
	// rather than the mutation's pending state, as a fast check can settle in
	// the same render that starts it.
	const focusSupportAfterCheck = useRef( false );

	useEffect( () => {
		if ( ! isRestrictedPremium || ! focusSupportAfterCheck.current ) {
			return;
		}

		focusSupportAfterCheck.current = false;

		// Only when the removed button took focus with it: a reader who moved on
		// while the check ran keeps their place.
		if ( ! document.activeElement || document.activeElement === document.body ) {
			supportRef.current?.focus();
		}
	}, [ isRestrictedPremium ] );

	const showContinue = inCart && !! config.showContinueCtaInCart;
	let cartButtonLabel: string = __( 'Add to cart' );
	let cartButtonIcon = cartIcon;

	if ( showContinue ) {
		cartButtonLabel = __( 'Continue' );
		cartButtonIcon = arrowRight;
	} else if ( inCart ) {
		cartButtonLabel = __( 'Remove from cart' );
	} else if ( config.showSelectCta ) {
		cartButtonLabel = __( 'Select' );
		cartButtonIcon = plus;
	}

	// Reported once per result set, when the row has a verdict, taken names included.
	useEffect( () => {
		const id = resultSet?.id;

		if ( isWaiting || ! id || resultSet.rendered.has( renderKey ) ) {
			return;
		}

		const report = recordNamePulseRender( { ...resultSet, id }, renderKey, group, position );
		events.onSuggestionRender(
			toNamePulseTracksSuggestion( row, position, priceRule ),
			undefined,
			getNamePulseRenderTracksProps( row, report )
		);
	} );
	const { nameRef, labelRef, limit: labelLimit } = useNamePulseLabelLimit( label );
	const isCard = variant === 'card';
	const nameSize = isCard ? 20 : undefined;
	const suffixText = (
		<Text
			as="span"
			size={ nameSize }
			weight={ isCard ? 400 : 600 }
			variant={ isUnavailable ? 'muted' : undefined }
		>
			{ suffix ? `.${ suffix }` : '' }
		</Text>
	);

	return (
		<div
			className={ clsx( 'name-pulse-row', isCard && 'name-pulse-row--card' ) }
			data-domain={ domainName }
			data-status={ NamePulseDomainStatus[ status ].toLowerCase() }
		>
			<span ref={ nameRef } className="name-pulse-row__name">
				{ wrapName ? (
					<span className="name-pulse-row__domain name-pulse-row__domain--wrap">
						<Text as="span" size={ nameSize } variant="muted">
							{ label }
						</Text>
						<wbr />
						{ suffixText }
					</span>
				) : (
					<Tooltip text={ domainName }>
						<span className="name-pulse-row__domain">
							<Text
								ref={ labelRef }
								as="span"
								size={ nameSize }
								variant="muted"
								truncate
								ellipsizeMode="middle"
								limit={ labelLimit }
							>
								{ label }
							</Text>
							{ suffixText }
						</span>
					</Tooltip>
				) }
				{ showPremiumBadge && (
					<span className="name-pulse-row__badges">
						<NamePulsePremiumBadge isRestricted={ isRestrictedPremium } />
					</span>
				) }
			</span>
			<span className="name-pulse-row__status">
				{ isWaiting && (
					<span className="name-pulse-row__skeleton" role="img" aria-label={ __( 'Checking…' ) } />
				) }
				{ isUnknown && <Text variant="muted">{ __( 'Couldn’t check' ) }</Text> }
				{ isUnavailable && <Text variant="muted">{ __( 'Unavailable' ) }</Text> }
				{ isPremiumPriceMissing && ! isPremiumPriceError && (
					<span
						className="name-pulse-row__skeleton"
						role="img"
						aria-label={ __( 'Checking price…' ) }
					/>
				) }
				{ isAvailable && ! isPremiumPriceMissing && (
					<Price result={ row } variant={ variant } priceRule={ priceRule } />
				) }
				{ error && ! isRestrictedPremium && (
					<Tooltip delay={ 0 } text={ error.message } placement="top">
						<Button
							className="name-pulse-row__cart name-pulse-row__cart--error"
							icon={ caution }
							label={ error.message }
							showTooltip={ false }
							isDestructive
							variant="primary"
							size="compact"
							disabled
							accessibleWhenDisabled
						/>
					</Tooltip>
				) }
				{ isRestrictedPremium && (
					<Button
						ref={ supportRef }
						className="name-pulse-row__cart"
						icon={ envelope }
						label={ __( 'Interested in this domain? Contact support' ) }
						href="https://wordpress.com/help/contact"
						size="compact"
					/>
				) }
				{ /* One button for adding and continuing, so it keeps focus when the
				     result goes to the cart. */ }
				{ isAvailable && ! isRestrictedPremium && ! error && (
					<Button
						className="name-pulse-row__cart"
						icon={ cartButtonIcon }
						label={ cartButtonLabel }
						variant={ inCart ? 'primary' : undefined }
						size="compact"
						isPressed={ showContinue }
						isBusy={ ! showContinue && isPending }
						disabled={ showContinue ? isMutating : isPending }
						accessibleWhenDisabled={ showContinue }
						aria-pressed={ showContinue ? 'mixed' : inCart }
						onClick={ () => {
							if ( showContinue ) {
								events.onContinue();
								return;
							}

							focusSupportAfterCheck.current = ! inCart;
							toggleCart();
						} }
					/>
				) }
			</span>
			{ policyNotice && (
				<NamePulsePolicyNoticeDialog
					notice={ policyNotice }
					open={ isPolicyNoticeOpen }
					isPending={ isPending }
					onConfirm={ confirmPolicyNotice }
					onClose={ closePolicyNotice }
				/>
			) }
			{ trademarkClaimsNoticeInfo && (
				<DomainSearchTrademarkClaimsModal
					domainName={ domainName }
					trademarkClaimsNoticeInfo={ trademarkClaimsNoticeInfo }
					onAccept={ acceptTrademarkClaim }
					onClose={ closeTrademarkClaims }
				/>
			) }
		</div>
	);
};

export const NamePulseResultRowSkeleton = ( {
	variant = 'row',
}: {
	variant?: NamePulseResultRowVariant;
} ) => (
	<div
		className={ clsx(
			'name-pulse-row',
			'name-pulse-row--skeleton',
			variant === 'card' && 'name-pulse-row--card'
		) }
		aria-hidden="true"
	>
		<span className="name-pulse-row__skeleton name-pulse-row__skeleton--name" />
		<span className="name-pulse-row__skeleton" />
	</div>
);
