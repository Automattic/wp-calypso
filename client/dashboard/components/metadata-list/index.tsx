import { Stack } from '@wordpress/ui';
import { Text } from '../text';
import './style.scss';

interface MetadataListProps {
	children?: React.ReactNode;
}

type MetadataItemProps =
	| { title: React.ReactNode; children?: React.ReactNode }
	| { title?: React.ReactNode; children: React.ReactNode };

const MetadataList = ( { children }: MetadataListProps ) => {
	if ( ! children ) {
		return null;
	}

	return (
		<Stack
			gap="xs"
			align="center"
			justify="flex-start"
			wrap="wrap"
			className="dashboard-metadata-list"
		>
			{ children }
		</Stack>
	);
};

const MetadataItem = ( { children, title }: MetadataItemProps ) => {
	if ( ! children && ! title ) {
		return null;
	}

	return (
		<Stack
			gap="xs"
			align="center"
			justify="space-between"
			className="dashboard-metadata-list-item"
			style={ { flexShrink: 0 } }
		>
			{ title && <Text tone="muted">{ title }</Text> }
			{ children && <div className="dashboard-metadata-list-item-children">{ children }</div> }
		</Stack>
	);
};

export { MetadataList, MetadataItem };
