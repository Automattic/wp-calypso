import { useI18n } from '@wordpress/react-i18n';
import { Badge, Popover, VisuallyHidden } from '@wordpress/ui';

export const NamePulsePremiumBadge = ( {
	isRestricted = false,
}: {
	/** Set when the price is over what can be bought online, as on the classic page. */
	isRestricted?: boolean;
} ) => {
	const { __ } = useI18n();
	const label = isRestricted ? __( 'Restricted premium' ) : __( 'Premium' );
	const description = isRestricted
		? __(
				"This premium domain is currently not available at WordPress.com. Please contact support if you're interested in this domain."
			)
		: __(
				'Premium domain names are usually short, easy to remember, contain popular keywords, or some combination of these factors. Premium domain names are not eligible for purchase using the free plan domain credit.'
			);

	return (
		<Badge
			intent="informational"
			infotip={ {
				popover: Popover,
				popup: (
					<Popover.Popup className="name-pulse-premium-badge__popup">
						<VisuallyHidden render={ <Popover.Title /> }>{ label }</VisuallyHidden>
						<Popover.Description>{ description }</Popover.Description>
					</Popover.Popup>
				),
			} }
		>
			{ label }
		</Badge>
	);
};
