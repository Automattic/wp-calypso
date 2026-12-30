import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { Button, ButtonLink, Card, Dialog, Icon, Link, Stack, Text, Tooltip } from '@wordpress/ui';
import { useEffect, useRef, useState } from 'react';
import { SocialLogoData } from 'social-logos';
import FoilEdge from './foil-edge';
import type { ComponentProps, ReactElement, ReactNode } from 'react';

import './style.scss';

export interface CelebrationModalProps {
	siteName?: string;
	siteDomain: string;
	siteUrl?: string;
	preview?: ReactNode;
	hasCustomDomain: boolean;
	/** Whether the plan includes a free domain that the site hasn't used yet. */
	hasFreeDomainOffer: boolean;
	upsellHref: string;
	onUpsellClick: () => void;
	onClose: () => void;
}

// `Icon` renders an `<svg>` element, so it takes the logo's own SVG.
function getLogo( name: string ) {
	return SocialLogoData.find( ( logo ) => logo.name === name )?.svg as ReactElement<
		ComponentProps< 'svg' >
	>;
}

function getShareLinks( siteUrl: string, siteName: string ) {
	const url = encodeURIComponent( siteUrl );
	const name = encodeURIComponent( siteName );
	const nameAndUrl = encodeURIComponent( `${ siteName } ${ siteUrl }` );

	return [
		{
			icon: 'x',
			label: __( 'Share on X' ),
			href: `https://x.com/intent/post?url=${ url }&text=${ name }`,
		},
		{
			icon: 'facebook',
			label: __( 'Share on Facebook' ),
			href: `https://www.facebook.com/sharer/sharer.php?u=${ url }`,
		},
		{
			icon: 'whatsapp',
			label: __( 'Share on WhatsApp' ),
			href: `https://api.whatsapp.com/send?text=${ nameAndUrl }`,
		},
		{
			icon: 'bluesky',
			label: __( 'Share on Bluesky' ),
			href: `https://bsky.app/intent/compose?text=${ nameAndUrl }`,
		},
		{
			icon: 'mail',
			label: __( 'Share by email' ),
			href: `mailto:?subject=${ name }&body=${ nameAndUrl }`,
		},
	];
}

export default function CelebrationModal( {
	siteName,
	siteDomain,
	siteUrl,
	preview,
	hasCustomDomain,
	hasFreeDomainOffer,
	upsellHref,
	onUpsellClick,
	onClose,
}: CelebrationModalProps ) {
	const viewSiteRef = useRef< HTMLAnchorElement >( null );
	const [ isCopied, setIsCopied ] = useState( false );
	const name = decodeEntities( siteName ?? '' );

	useEffect( () => {
		if ( ! isCopied ) {
			return;
		}
		const timeout = setTimeout( () => setIsCopied( false ), 2000 );
		return () => clearTimeout( timeout );
	}, [ isCopied ] );

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText( siteUrl ?? siteDomain );
			setIsCopied( true );
		} catch {
			// The button keeps its label, and the address above can still be copied by hand.
		}
	};

	return (
		<Dialog.Root open onOpenChange={ ( isOpen ) => ! isOpen && onClose() }>
			<Dialog.Popup className="site-launch-celebration-modal" initialFocus={ viewSiteRef }>
				<FoilEdge />
				<Dialog.CloseIconButton className="site-launch-celebration-modal__close" />
				<Dialog.Content className="site-launch-celebration-modal__content">
					<Stack direction="column" gap="2xl" className="site-launch-celebration-modal__stage">
						<Stack direction="column" align="center" gap="xs">
							<Dialog.Title className="site-launch-celebration-modal__title">
								{ __( 'Your site is live!' ) }
							</Dialog.Title>
							<Dialog.Description>
								{ __( 'Anyone can visit it now. Share it with the world.' ) }
							</Dialog.Description>
						</Stack>
						<Card.Root className="site-launch-celebration-modal__card">
							{ preview }
							<Card.Content
								className="site-launch-celebration-modal__details"
								render={ <Stack direction="column" gap="xs" /> }
							>
								{ name && <Text variant="heading-lg">{ name }</Text> }
								<Text render={ <div /> } className="site-launch-celebration-modal__address">
									<span>{ siteDomain }</span>
									{ ! hasCustomDomain && (
										<Link
											className="site-launch-celebration-modal__domain-link"
											href={ upsellHref }
											onClick={ onUpsellClick }
										>
											{ hasFreeDomainOffer ? __( 'Get a free domain' ) : __( 'Get your domain' ) }
										</Link>
									) }
								</Text>
							</Card.Content>
						</Card.Root>
					</Stack>
				</Dialog.Content>
				<Dialog.Footer className="site-launch-celebration-modal__footer">
					{ siteUrl && (
						<Tooltip.Provider>
							<Stack gap="xs" className="site-launch-celebration-modal__share">
								{ getShareLinks( siteUrl, name || siteDomain ).map( ( { icon, label, href } ) => (
									<Tooltip.Root key={ icon }>
										<Tooltip.Trigger
											render={
												<ButtonLink
													className="site-launch-celebration-modal__share-link"
													variant="minimal"
													tone="neutral"
													size="compact"
													aria-label={ label }
													// Set here, `target` doesn't add an arrow next to the logo.
													render={ <a href={ href } target="_blank" rel="noopener noreferrer" /> }
												/>
											}
										>
											<Icon icon={ getLogo( icon ) } size={ 24 } />
										</Tooltip.Trigger>
										<Tooltip.Popup>{ label }</Tooltip.Popup>
									</Tooltip.Root>
								) ) }
							</Stack>
						</Tooltip.Provider>
					) }
					<Stack gap="sm" className="site-launch-celebration-modal__actions">
						<Button variant="outline" tone="neutral" onClick={ handleCopy }>
							{ isCopied ? __( 'Copied!' ) : __( 'Copy link' ) }
						</Button>
						{ siteUrl && (
							<ButtonLink
								ref={ viewSiteRef }
								href={ siteUrl }
								rel="noopener noreferrer"
								openInNewTab
							>
								{ __( 'View site' ) }
							</ButtonLink>
						) }
					</Stack>
				</Dialog.Footer>
			</Dialog.Popup>
		</Dialog.Root>
	);
}
