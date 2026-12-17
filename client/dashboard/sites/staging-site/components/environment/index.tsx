import { Icon, __experimentalText as Text } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { staging, production } from '../../../../components/icons';

export type EnvironmentType = 'production' | 'staging';

interface EnvironmentProps {
	environmentType: EnvironmentType;
}

const Environment = ( { environmentType }: EnvironmentProps ) => {
	const icon = environmentType === 'staging' ? staging : production;
	const label = environmentType === 'staging' ? __( 'Staging' ) : __( 'Production' );

	return (
		<Stack gap="sm" align="center" justify="flex-start" style={ { flexShrink: 0 } }>
			<Icon icon={ icon } size={ 20 } />
			<Text weight={ 500 }>{ label }</Text>
		</Stack>
	);
};

export default Environment;
