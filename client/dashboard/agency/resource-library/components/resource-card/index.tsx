import { Stack } from '@wordpress/ui';
import { memo } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';
import ResourceBadges from '../resource-badges';
import ResourceCardHeader from '../resource-card-header';
import ResourceLink from '../resource-link';
import type { SelectResource } from '../../types';
import type { AgencyEnablementResource } from '@automattic/api-core';

import './style.scss';

interface ResourceCardProps {
	resource: AgencyEnablementResource;
	onSelect: SelectResource;
}

function ResourceCard( { resource, onSelect }: ResourceCardProps ) {
	return (
		<Card className="dashboard-resources-learn__card" isBorderless>
			<ResourceCardHeader
				resource={ resource }
				title={ <ResourceLink resource={ resource } onSelect={ onSelect } /> }
			/>
			<CardBody>
				<Stack direction="column" gap="md" justify="flex-start">
					<Text tone="muted" className="dashboard-resources-learn__card-description">
						{ resource.description }
					</Text>
					<ResourceBadges resource={ resource } />
				</Stack>
			</CardBody>
		</Card>
	);
}

// Search and filters re-render the grid, but leave each card's props unchanged.
export default memo( ResourceCard );
