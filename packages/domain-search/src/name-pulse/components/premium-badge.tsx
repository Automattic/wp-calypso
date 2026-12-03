import { useI18n } from '@wordpress/react-i18n';
import { Badge, Popover, VisuallyHidden } from '@wordpress/ui';

export const NamePulsePremiumBadge = () => {
	const { __ } = useI18n();
	const label = __( 'Premium' );

	return (
		<Badge
			intent="informational"
			infotip={ {
				popover: Popover,
				popup: (
					<Popover.Popup className="name-pulse-premium-badge__popup">
						<VisuallyHidden render={ <Popover.Title /> }>{ label }</VisuallyHidden>
						<Popover.Description>
							{ __(
								'Premium domain names are usually short, easy to remember, contain popular keywords, or some combination of these factors. Premium domain names are not eligible for purchase using the free plan domain credit.'
							) }
						</Popover.Description>
					</Popover.Popup>
				),
			} }
		>
			{ label }
		</Badge>
	);
};
