import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';

/**
 * Agency Partner: the partner directory listing the tier unlocks, before a partner manager
 * and lead matching arrive at Pro.
 */
export default function DirectoryCard( {
	isListed,
	href,
	onItemClick,
}: {
	isListed?: boolean;
	href: string;
	onItemClick?: ( id: string ) => void;
} ) {
	return (
		<Card className="a4a-home-side">
			<div className="a4a-home-side__body">
				<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
					{ isListed
						? __( 'You’re in the Partner Directory' )
						: __( 'Get listed in the Partner Directory' ) }
				</Text>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ isListed
						? __(
								'Clients looking for an agency can find you there. Keep your profile current, and reach Pro to get leads matched to you.'
							)
						: __(
								'You’ve reached Agency Partner. Finish your profile and link some client work, and we’ll list you in the Woo, Pressable, WordPress.com and Jetpack directories.'
							) }
				</Text>
				<div className="a4a-home-side__action">
					<Button
						variant={ isListed ? 'secondary' : 'primary' }
						href={ href }
						onClick={ () => onItemClick?.( 'partner-directory' ) }
					>
						{ isListed ? __( 'Edit your profile' ) : __( 'Finish your profile' ) }
					</Button>
				</div>
			</div>
		</Card>
	);
}
