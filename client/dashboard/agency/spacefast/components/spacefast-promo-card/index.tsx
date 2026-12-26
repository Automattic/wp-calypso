import { Button, Icon } from '@wordpress/components';
import { focus } from '@wordpress/dom';
import { __ } from '@wordpress/i18n';
import { check, close, pause, play } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useRef, useState } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import NewTabLabel from '../../../components/new-tab-label';
import { SPACEFAST_REDEEM_URL } from '../../constants';
import SpacefastLogo from '../spacefast-logo';
import SpacefastTermsModal from '../spacefast-terms-modal';
import type { ReactNode } from 'react';

import './style.scss';

interface SpacefastPromoCardProps {
	title: string;
	description: string;
	features: string[];
	/** Shown in turn after the logo, each with its label. */
	samples: { image: string; label: string }[];
	onRedeemClick: () => void;
	/** Links shown after the redeem button. */
	secondaryActions?: ReactNode;
	/** Adds a close button. Focus moves on to what follows the card before this is called. */
	onClose?: () => void;
}

/**
 * The Spacefast launch promo card shared by the Dev tools and Prospect reports pages:
 * Spacefast's green panel with its logo and a loop of samples beside the offer. Temporary:
 * delete it with the promos when the launch offer ends.
 */
export default function SpacefastPromoCard( {
	title,
	description,
	features,
	samples,
	onRedeemClick,
	secondaryActions,
	onClose,
}: SpacefastPromoCardProps ) {
	const cardRef = useRef< HTMLElement >( null );
	const [ isTermsOpen, setIsTermsOpen ] = useState( false );
	const [ isPaused, setIsPaused ] = useState( false );

	const handleClose = () => {
		// The card is about to unmount, so hand focus to the next stop after it instead
		// of letting it fall back to the page.
		const card = cardRef.current;
		const next = card
			? focus.tabbable
					.find( card.ownerDocument.body )
					.find(
						( element ) =>
							! card.contains( element ) &&
							!! ( card.compareDocumentPosition( element ) & Node.DOCUMENT_POSITION_FOLLOWING )
					)
			: undefined;
		( next as HTMLElement | undefined )?.focus();
		onClose?.();
	};

	return (
		<Card ref={ cardRef } size="large" className="a4a-spacefast-promo">
			<div className="a4a-spacefast-promo__layout">
				<div className={ clsx( 'a4a-spacefast-promo__media', { 'is-paused': isPaused } ) }>
					<SpacefastLogo className="a4a-spacefast-promo__logo" />
					<SpacefastLogo className="a4a-spacefast-promo__logo-badge" />
					<span className="a4a-spacefast-promo__captions" aria-hidden="true">
						{ samples.map( ( { label } ) => (
							<span key={ label } className="a4a-spacefast-promo__caption">
								{ label }
							</span>
						) ) }
						<span className="a4a-spacefast-promo__tagline">
							{ __( 'Build anything. Live in seconds.' ) }
						</span>
					</span>
					{ samples.map( ( { image } ) => (
						<img
							key={ image }
							className="a4a-spacefast-promo__sample"
							src={ image }
							alt=""
							loading="lazy"
							decoding="async"
						/>
					) ) }
					<Button
						className="a4a-spacefast-promo__playback"
						icon={ isPaused ? play : pause }
						label={ isPaused ? __( 'Play' ) : __( 'Pause' ) }
						size="small"
						onClick={ () => setIsPaused( ! isPaused ) }
					/>
				</div>
				<CardBody className="a4a-spacefast-promo__body">
					{ onClose && (
						<Button
							className="a4a-spacefast-promo__close"
							icon={ close }
							size="small"
							label={ __( 'Close' ) }
							onClick={ handleClose }
						/>
					) }
					<Stack direction="column" gap="lg" align="flex-start">
						<Stack
							gap="sm"
							align="center"
							justify="flex-start"
							wrap="wrap"
							className={ clsx( 'a4a-spacefast-promo__title', { 'is-dismissible': !! onClose } ) }
						>
							<Heading level={ 2 } variant="heading-xl">
								{ title }
							</Heading>
							<Badge intent="stable">{ __( 'New' ) }</Badge>
							<Badge intent="draft">{ __( 'Build with AI' ) }</Badge>
						</Stack>
						<Text variant="body-lg">{ description }</Text>
						<Stack
							direction="column"
							gap="xs"
							render={ <ul /> }
							role="list"
							className="a4a-spacefast-promo__features"
						>
							{ features.map( ( feature ) => (
								<Stack
									gap="xs"
									align="flex-start"
									justify="flex-start"
									render={ <li /> }
									key={ feature }
								>
									<Icon icon={ check } size={ 24 } className="a4a-spacefast-promo__check" />
									<Text variant="body-lg">{ feature }</Text>
								</Stack>
							) ) }
						</Stack>
						<Stack gap="lg" align="center" justify="flex-start" wrap="wrap">
							<Button
								__next40pxDefaultSize
								variant="primary"
								href={ SPACEFAST_REDEEM_URL }
								target="_blank"
								rel="noreferrer"
								onClick={ onRedeemClick }
							>
								<NewTabLabel>{ __( 'Start your 30 days' ) }</NewTabLabel>
							</Button>
							{ secondaryActions }
							<Button variant="link" onClick={ () => setIsTermsOpen( true ) }>
								{ __( 'Offer terms' ) }
							</Button>
						</Stack>
						{ isTermsOpen && <SpacefastTermsModal onClose={ () => setIsTermsOpen( false ) } /> }
					</Stack>
				</CardBody>
			</div>
		</Card>
	);
}
