import config from '@automattic/calypso-config';
import { Button, Gridicon } from '@automattic/components';
import styled from '@emotion/styled';
import clsx from 'clsx';
import { useEffect } from 'react';
import AsyncLoad from 'calypso/components/async-load';
import { useMarketingMessage } from './use-marketing-message';
import './style.scss';

const loadJitm = () =>
	import( /* webpackChunkName: "async-load-calypso-blocks-jitm" */ 'calypso/blocks/jitm' );

type NudgeProps = {
	siteId?: number | null;
	path?: string;
};

type JITMTProps = {
	id: string;
	template: string;
	message?: string;
	CTA?: Partial< {
		message: string;
		hook: string;
		newWindow: boolean;
		primary: boolean;
		link: string;
		target: string;
	} >;
};

const Container = styled.div`
	display: flex;

	&.is-signup-plans {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		z-index: 31;

		@media ( max-width: 782px ) {
			position: fixed;
		}
	}
`;

const Message = styled.div< { isPlansStep: boolean } >`
	position: relative;
	display: flex;
	justify-content: ${ ( props ) => ( props.isPlansStep ? 'center' : 'space-between' ) };
	align-items: center;
	background-color: var(
		${ ( props ) => ( props.isPlansStep ? '--color-accent-5' : '--color-neutral-80' ) }
	);
	color: var( ${ ( props ) => ( props.isPlansStep ? '--color-text' : '--color-text-inverted' ) } );
	padding: 1em 2.5em;
	margin-bottom: 9px;
	flex-grow: 1;

	.button {
		position: ${ ( props ) => ( props.isPlansStep ? 'absolute' : 'relative' ) };
		display: flex;
		align-self: flex-start;
		min-width: 26px;
		min-height: 26px;
		left: ${ ( props ) => ( props.isPlansStep ? 'auto' : '1.5em' ) };
		right: ${ ( props ) => ( props.isPlansStep ? '10px' : 'auto' ) };
		color: var(
			${ ( props ) => ( props.isPlansStep ? '--color-text' : '--color-text-inverted' ) }
		);

		&:hover {
			color: var(
				${ ( props ) => ( props.isPlansStep ? '--color-text' : '--color-text-inverted' ) }
			);
		}
	}
`;

const Text = styled.p`
	white-space: pre-wrap;
	text-indent: -1.5em;
	margin: 0;
`;

function slugify( text: string ) {
	return text
		.trim()
		.toLowerCase()
		.replace( /[^a-z0-9]+/g, '-' )
		.replace( /^-+|-+$/g, '' );
}

const limitedTimeOfferDiscountNudge = () => {
	return (
		<AsyncLoad
			require={ loadJitm }
			placeholder={ null }
			loadFailureFallback={ null }
			messagePath="calypso:plans:lto_notices"
			onClick={ ( jitm: JITMTProps ) => {
				jitm.message =
					'Discount coupon applied! Select your plan below and check your final discounted price at checkout.';
				jitm.CTA = {};
			} }
		/>
	);
};

export default function MarketingMessage( { siteId = null, path = '' }: NudgeProps ) {
	const [ isFetching, messages, removeMessage ] = useMarketingMessage( siteId );
	const hasNudge = ! isFetching && messages.length > 0;

	useEffect( () => {
		document.body.classList.toggle( 'has-marketing-message', hasNudge );
	}, [ hasNudge ] );

	if ( ! hasNudge ) {
		if ( config.isEnabled( 'jitms' ) ) {
			return limitedTimeOfferDiscountNudge();
		}
		return null;
	}

	const classNames = clsx( 'nudge-container', { [ `is-${ slugify( path ) }` ]: path } );

	return (
		<Container className={ classNames } role="status">
			{ messages.map( ( msg ) => (
				<Message key={ msg.id } isPlansStep={ path === 'signup/plans' }>
					<Text>{ msg.text }</Text>
					<Button compact borderless onClick={ () => removeMessage( msg.id ) }>
						<Gridicon icon="cross" size={ 24 } />
					</Button>
				</Message>
			) ) }
		</Container>
	);
}
