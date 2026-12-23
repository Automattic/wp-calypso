import { Button, CheckboxControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Notice } from '../../../../components/notice';
import { Text } from '../../../../components/text';
import type { LockoutRisk } from '../../utils/lockout';

function getVisitorText( ip?: string, countryName?: string ) {
	if ( ip && countryName ) {
		return sprintf(
			/* translators: %1$s: an IP address, %2$s: a country name */
			__( 'You seem to be visiting from the IP address %1$s, in %2$s.' ),
			ip,
			countryName
		);
	}
	if ( ip ) {
		/* translators: %s: an IP address */
		return sprintf( __( 'You seem to be visiting from the IP address %s.' ), ip );
	}
	if ( countryName ) {
		/* translators: %s: a country name */
		return sprintf( __( 'You seem to be visiting from %s.' ), countryName );
	}
	return '';
}

function getExplanation( risk: Exclude< LockoutRisk, null > ) {
	switch ( risk ) {
		case 'match':
			return __(
				'This rule matches your IP address or country, so it might stop you from visiting your site and its admin pages. You can still turn the rule off here.'
			);
		case 'admin':
			return __(
				'This rule blocks everyone, including you, from WordPress admin or its login page. You can still turn the rule off here.'
			);
		default:
			return __(
				'We couldn’t check whether this rule matches your IP address, country or network. If it does, it might stop you from visiting your site and its admin pages. You can still turn the rule off here.'
			);
	}
}

/**
 * Asks for confirmation before saving a rule that could block the person adding it, and
 * offers to leave their IP address out of it.
 */
export default function LockoutWarning( {
	risk,
	ip,
	countryName,
	confirmed,
	disabled,
	onConfirm,
	onAddException,
}: {
	risk: Exclude< LockoutRisk, null >;
	ip?: string;
	countryName?: string;
	confirmed: boolean;
	disabled?: boolean;
	onConfirm: ( confirmed: boolean ) => void;
	onAddException?: () => void;
} ) {
	const explanation = getExplanation( risk );

	return (
		<Notice
			variant="warning"
			title={
				risk === 'unknown' ? __( 'This rule might block you' ) : __( 'This rule could block you' )
			}
		>
			<Stack direction="column" gap="md">
				<Text>
					{ [ getVisitorText( ip, countryName ), explanation ].filter( Boolean ).join( ' ' ) }
				</Text>
				{ onAddException && ip && (
					<Stack gap="sm" align="center" justify="flex-start">
						<Button
							variant="secondary"
							disabled={ disabled }
							onClick={ onAddException }
							__next40pxDefaultSize
						>
							{ sprintf(
								/* translators: %s: the visitor's IP address */
								__( 'Don’t apply it to my IP address (%s)' ),
								ip
							) }
						</Button>
					</Stack>
				) }
				<CheckboxControl
					label={ __( 'I understand this rule could block me' ) }
					checked={ confirmed }
					disabled={ disabled }
					onChange={ onConfirm }
					__nextHasNoMarginBottom
				/>
			</Stack>
		</Notice>
	);
}
