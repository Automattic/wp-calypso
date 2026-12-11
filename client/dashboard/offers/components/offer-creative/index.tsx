import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { getThemeClassName } from '../../utils';
import type { Offer, OfferSite } from '../../types';

import './style.scss';

type CreativeOffer = Pick<
	Offer,
	'theme' | 'creative' | 'discountLabel' | 'discountNote' | 'pricing'
>;

const TRIAL_DAYS = 14;
const MONTH_DAYS = 30;

/** A month on a calendar, with the free days ticked off in green. */
function Trial( { offer }: { offer: CreativeOffer } ) {
	return (
		<div className="offers-creative__card offers-creative__calendar">
			<div className="offers-creative__calendar-head">
				{ offer.discountLabel } { offer.discountNote }
			</div>
			<div className="offers-creative__calendar-grid">
				{ Array.from( { length: MONTH_DAYS }, ( _, index ) => {
					const isFree = index < TRIAL_DAYS;
					return (
						<span
							key={ index }
							className={ clsx( 'offers-creative__calendar-day', { 'is-free': isFree } ) }
						>
							{ isFree ? (
								<svg viewBox="0 0 16 16">
									<path d="M3.5 8.5 6.75 11.5 12.5 5" />
								</svg>
							) : (
								index + 1
							) }
						</span>
					);
				} ) }
			</div>
		</div>
	);
}

/** The plan, its old price struck through and the new one beside it. */
function Plan( { offer }: { offer: CreativeOffer } ) {
	const { plan = '', was = '', now = '' } = offer.pricing ?? {};
	return (
		<div className="offers-creative__card offers-creative__plan">
			<span className="offers-creative__plan-name">{ plan }</span>
			<span className="offers-creative__plan-prices">
				<s>{ was }</s>
				<b>{ now }</b>
				<small>{ __( '/mo' ) }</small>
			</span>
		</div>
	);
}

// PLACEHOLDER prices. Production reads each term's price from the plan catalogue.
const TERMS = [
	{ label: __( '1 year' ), price: '$25' },
	{ label: __( '2 years' ), price: '$19' },
	{ label: __( '3 years' ), price: '$14' },
];

/** What a month costs on each term, with the longest highlighted. */
function Terms() {
	return (
		<div className="offers-creative__card offers-creative__terms">
			{ TERMS.map( ( { label, price }, index ) => (
				<div
					key={ label }
					className={ clsx( 'offers-creative__terms-row', {
						'is-best': index === TERMS.length - 1,
					} ) }
				>
					<span>{ label }</span>
					<b>
						{ price }
						<small>{ __( '/mo' ) }</small>
					</b>
				</div>
			) ) }
		</div>
	);
}

/** A backup log: the things the bundle does, shown as done. */
function Backup() {
	const rows = [
		{ title: __( 'Backup complete' ), detail: __( 'Today, 3:00 AM' ) },
		{ title: __( 'Scan finished' ), detail: __( 'No threats found' ) },
		{ title: __( 'Restore point' ), detail: __( 'Ready' ) },
	];
	return (
		<div className="offers-creative__card offers-creative__backup">
			{ rows.map( ( { title, detail } ) => (
				<div key={ title } className="offers-creative__backup-row">
					<span className="offers-creative__backup-dot" />
					<span className="offers-creative__backup-title">{ title }</span>
					<span className="offers-creative__backup-detail">{ detail }</span>
				</div>
			) ) }
		</div>
	);
}

/** A mailbox on your own domain, with the free months as a label. */
function Mailbox( { offer }: { offer: CreativeOffer } ) {
	return (
		<div className="offers-creative__card offers-creative__mailbox">
			<div className="offers-creative__mailbox-account">
				<span className="offers-creative__mailbox-avatar">Y</span>
				<span className="offers-creative__mailbox-address">you@yourname.com</span>
			</div>
			<span className="offers-creative__mailbox-line" />
			<span className="offers-creative__mailbox-line is-short" />
			<span className="offers-creative__mailbox-free">
				{ offer.discountLabel } { offer.discountNote }
			</span>
		</div>
	);
}

function Domain( { offer }: { offer: CreativeOffer } ) {
	return (
		<div className="offers-creative__domain">
			<div className="offers-creative__domain-bar">
				<span className="offers-creative__domain-lock" />
				<span className="offers-creative__domain-name">yourname</span>
				<span className="offers-creative__domain-tld">.com</span>
			</div>
			<span className="offers-creative__domain-stamp">
				{ offer.discountLabel } { offer.discountNote }
			</span>
		</div>
	);
}

/** Six blocks used, two newly added, two spare. */
function getMeterClass( index: number ) {
	if ( index < 6 ) {
		return 'is-full';
	}
	return index < 8 ? 'is-new' : '';
}

function Storage( { offer }: { offer: CreativeOffer } ) {
	return (
		<div className="offers-creative__storage">
			<span className="offers-creative__storage-number">{ offer.discountLabel }</span>
			<div className="offers-creative__storage-meter" aria-hidden="true">
				{ Array.from( { length: 10 }, ( _, index ) => (
					<i key={ index } className={ getMeterClass( index ) } />
				) ) }
			</div>
			<span className="offers-creative__storage-note">{ offer.discountNote }</span>
		</div>
	);
}

/** The site whose plan has lapsed, and the plan that expired on it. */
function Renew( { offer, site }: { offer: CreativeOffer; site?: OfferSite } ) {
	const name = site?.name ?? __( 'Your site' );
	return (
		<div className="offers-creative__card offers-creative__renew">
			<div className="offers-creative__renew-site">
				<span className="offers-creative__renew-avatar">{ name.charAt( 0 ).toUpperCase() }</span>
				<span className="offers-creative__renew-text">
					<b>{ name }</b>
					<small>{ site?.url ?? 'yoursite.com' }</small>
				</span>
			</div>
			<div className="offers-creative__renew-plan">
				<span>{ site?.planName ?? __( 'Your plan' ) }</span>
				<span className="offers-creative__renew-chip">{ __( 'Expired' ) }</span>
			</div>
			<div className="offers-creative__renew-offer">
				<b>{ offer.discountLabel }</b>
				<span>{ offer.discountNote }</span>
				<small>{ __( 'on renewal' ) }</small>
			</div>
		</div>
	);
}

/**
 * The ad itself: a picture of what the offer is for, drawn at any size from the box it sits in.
 * Each shows the product, such as the plan and its price, a backup log or the site that needs
 * renewing, so there is something to read before the headline.
 */
export function OfferCreative( {
	offer,
	site,
	className,
}: {
	offer: CreativeOffer;
	site?: OfferSite;
	className?: string;
} ) {
	let content;
	switch ( offer.creative ) {
		case 'trial':
			content = <Trial offer={ offer } />;
			break;
		case 'plan':
			content = <Plan offer={ offer } />;
			break;
		case 'terms':
			content = <Terms />;
			break;
		case 'backup':
			content = <Backup />;
			break;
		case 'mailbox':
			content = <Mailbox offer={ offer } />;
			break;
		case 'domain':
			content = <Domain offer={ offer } />;
			break;
		case 'storage':
			content = <Storage offer={ offer } />;
			break;
		case 'renew':
			content = <Renew offer={ offer } site={ site } />;
			break;
	}
	return (
		<div
			className={ clsx(
				'offers-creative',
				`offers-creative--${ offer.creative }`,
				getThemeClassName( offer.theme ),
				className
			) }
			aria-hidden="true"
		>
			{ content }
		</div>
	);
}
