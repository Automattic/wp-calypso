import { DomainSearch, DomainSearchInline } from '@automattic/domain-search';
import CalypsoShoppingCartProvider from 'calypso/my-sites/checkout/calypso-shopping-cart-provider';
import {
	type WPCOMDomainSearchProps,
	useWPCOMDomainSearchProps,
} from './use-wpcom-domain-search-props';

const DomainSearchWithCartAndAnalytics = ( props: WPCOMDomainSearchProps ) => {
	const wpcomDomainSearchProps = useWPCOMDomainSearchProps( props );

	return <DomainSearch { ...props } { ...wpcomDomainSearchProps } />;
};

export const WPCOMDomainSearch = ( props: WPCOMDomainSearchProps ) => {
	return (
		<CalypsoShoppingCartProvider>
			<DomainSearchWithCartAndAnalytics { ...props } />
		</CalypsoShoppingCartProvider>
	);
};

/**
 * The domain search as one field with a list of suggestions, wired to the
 * WordPress.com cart and analytics as the full search is. For places already
 * inside the cart provider, such as checkout.
 */
export const WPCOMDomainSearchInline = ( {
	label,
	placeholder,
	...props
}: WPCOMDomainSearchProps & { label: string; placeholder?: string } ) => {
	const wpcomDomainSearchProps = useWPCOMDomainSearchProps( props );

	return (
		<DomainSearchInline
			{ ...props }
			{ ...wpcomDomainSearchProps }
			label={ label }
			placeholder={ placeholder }
		/>
	);
};
