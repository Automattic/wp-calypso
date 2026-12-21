// Prototype: borrowing WordPress.com's Launchpad checklist to see how it fits.
// eslint-disable-next-line no-restricted-imports
import CircularProgressBar from '@automattic/components/src/circular-progress-bar';
// eslint-disable-next-line no-restricted-imports
import { Checklist, ChecklistItem, type Task } from '@automattic/launchpad';
import { useNavigate } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { usePrototypeOverrides } from '../../components/prototype-controls/use-prototype-overrides';

/**
 * Approved, nothing earned yet: the first steps to earning, as the Launchpad checklist
 * WordPress.com uses. Rates are the program's published ones
 * (automattic.com/for-agencies/program-incentives).
 *
 * Which steps are done is set by the prototype controls for now: the real signals are
 * connected sites, the WooPayments store count, referrals and purchases.
 */
export default function StartEarningCard( {
	sitesHref,
	woopaymentsHref,
	referralsHref,
	marketplaceHref,
	canRefer = true,
	canBuy = true,
	onItemClick,
}: {
	sitesHref: string;
	woopaymentsHref: string;
	referralsHref: string;
	marketplaceHref: string;
	canRefer?: boolean;
	canBuy?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	const navigate = useNavigate();
	const plan = usePrototypeOverrides().plan ?? 'none';
	const doneCount = { none: 0, half: 2, all: 4 }[ plan ];

	const step = ( id: string, to: string, index: number, task: Partial< Task > ): Task => ( {
		id,
		completed: index < doneCount,
		disabled: false,
		useCalypsoPath: false,
		actionDispatch: () => {
			onItemClick?.( id );
			navigate( { to } );
		},
		...task,
	} );

	const tasks: Task[] = [
		step( 'connect-stores', sitesHref, 0, {
			title: __( 'Connect your client stores' ),
			subtitle: __( 'Stores you already run earn on WooPayments if you connect them by Jan 11.' ),
			badge_text: __( 'By Jan 11' ),
		} ),
		step( 'set-up-woopayments', woopaymentsHref, 1, {
			title: __( 'Set up WooPayments on a client store' ),
			subtitle: __( 'Earn $500 a year on every $1M a client store sells, paid quarterly.' ),
		} ),
		...( canRefer
			? [
					step( 'first-referral', referralsHref, 2, {
						title: __( 'Refer your first Woo extension' ),
						subtitle: __( 'Your client pays us directly, and you earn 50% on every renewal.' ),
					} ),
				]
			: [] ),
		...( canBuy
			? [
					step( 'first-purchase', marketplaceHref, 3, {
						title: __( 'Buy for a client at agency prices' ),
						subtitle: __(
							'Up to 77% off Woo extensions, Jetpack and hosting. Bill your client your own way.'
						),
					} ),
				]
			: [] ),
	];

	const completed = tasks.filter( ( task ) => task.completed ).length;

	return (
		<Card className="a4a-home-earn">
			<div className="a4a-home-earn__head">
				<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
					{ __( 'Start earning' ) }
				</Text>
				<CircularProgressBar size={ 32 } numberOfSteps={ tasks.length } currentStep={ completed } />
			</div>
			<Checklist highlightNextAction>
				{ tasks.map( ( task ) => (
					<ChecklistItem key={ task.id } task={ task } />
				) ) }
			</Checklist>
		</Card>
	);
}
