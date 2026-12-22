import { JetpackLogo } from '@automattic/components/src/logos/jetpack-logo';
import { WooCommerceWooLogo } from '@automattic/components/src/logos/woocommerce-woo-logo';
import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import { Stack } from '@wordpress/ui';
import pressableIcon from 'calypso/assets/images/pressable/pressable-icon.svg';
import type { AgencyPartnerDirectorySlug } from '@automattic/api-core';
import type { ReactNode } from 'react';

export type BrandMeta = {
	icon: ReactNode;
	url: string;
	profileUrl: string;
	isAvailable: boolean;
};

const DIRECTORY_BRANDS: Partial<
	Record< AgencyPartnerDirectorySlug, { host: string; icon: ReactNode } >
> = {
	wordpress: {
		host: 'wordpress.com',
		// An explicit className drops the component's default `wordpress-logo`
		// class, whose bottom margin would inflate the icon box.
		icon: <WordPressLogo size={ 24 } className="partner-directory-wordpress-logo" />,
	},
	woocommerce: { host: 'woocommerce.com', icon: <WooCommerceWooLogo width={ 36 } height={ 24 } /> },
	pressable: { host: 'pressable.com', icon: <img src={ pressableIcon } alt="" width={ 24 } /> },
	jetpack: { host: 'jetpack.com', icon: <JetpackLogo size={ 24 } /> },
};

/**
 * Returns the public directory URLs and icon for a partner directory brand.
 */
export function getBrandMeta(
	directory: AgencyPartnerDirectorySlug,
	agency?: { id: number; name: string } | null
): BrandMeta {
	const brand = DIRECTORY_BRANDS[ directory ];
	if ( ! brand ) {
		return {
			icon: undefined,
			url: '',
			profileUrl: '',
			isAvailable: false,
		};
	}

	const agencySlug =
		agency?.name
			.toLowerCase()
			.replace( /[^a-z0-9\s]/g, '' )
			.replace( /\s+/g, '-' )
			.replace( /^-+|-+$/g, '' ) || '-';
	const url = `https://${ brand.host }/development-services/`;

	return {
		// The fixed-width box keeps rows aligned: the Woo wordmark is wider
		// than the square logos, and the decoration slot sizes to content.
		icon: (
			<Stack
				gap="sm"
				align="center"
				justify="center"
				render={ <span /> }
				style={ { width: '36px' } }
			>
				{ brand.icon }
			</Stack>
		),
		url,
		profileUrl: `${ url }${ agencySlug }/${ agency?.id ?? '' }`,
		isAvailable: true,
	};
}
