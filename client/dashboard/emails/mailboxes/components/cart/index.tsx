import { useParams } from '@tanstack/react-router';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Button,
	// eslint-disable-next-line wpcalypso/no-unsafe-wp-apis
	__unstableMotion as motion,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { Card } from '../../../../components/card';
import { Text } from '../../../../components/text';
import { useDomainFromUrlParam } from '../../../hooks/use-domain-from-url-param';

import './style.scss';

const animation = {
	initial: {
		y: '100%',
		display: 'none',
		opacity: 0,
	},
	animateIn: {
		y: 0,
		display: 'flex',
		opacity: 1,
	},
};

export const Cart = ( {
	totalItems,
	totalPrice,
	disabled,
}: {
	totalItems: number;
	totalPrice: string;
	disabled?: boolean;
} ) => {
	const { recordTracksEvent } = useAnalytics();
	const { domainName } = useDomainFromUrlParam();
	const { provider } = useParams( { strict: false } );

	const mailboxCount = sprintf(
		// translators: %(mailboxes)s is the number of mailboxes selected.
		_n( '%(mailboxes)s mailbox', '%(mailboxes)s mailboxes', totalItems ),
		{
			mailboxes: String( totalItems ),
		}
	);

	return (
		<>
			<div className="cart__cushion" />
			<motion.div
				className="cart__container"
				initial={ animation.initial }
				animate={ animation.animateIn }
				transition={ { type: 'tween', duration: 0.25 } }
			>
				<Card isRounded={ false } elevation={ 2 } style={ { width: '100%' } }>
					<div className="cart">
						<HStack className="cart__content" spacing={ 2 }>
							<VStack spacing={ 2 } alignment="left">
								<Text size="footnote">{ mailboxCount }</Text>
								<Text className="cart-summary__total">{ totalPrice }</Text>
							</VStack>

							<Button
								variant="primary"
								__next40pxDefaultSize
								disabled={ disabled }
								type="submit"
								onClick={ () => {
									recordTracksEvent( 'calypso_dashboard_emails_add_mailbox_add_to_cart_click', {
										domain_name: domainName,
										mailbox_count: totalItems,
										provider,
									} );
								} }
							>
								{ __( 'Continue' ) }
							</Button>
						</HStack>
					</div>
				</Card>
			</motion.div>
		</>
	);
};
