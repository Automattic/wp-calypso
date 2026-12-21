interface KeyValueListProps {
	items: Array< { label: string; value: string } >;
}

export function KeyValueList( { items }: KeyValueListProps ) {
	return (
		<dl className="ai-ui-renderer__key-value-list">
			{ items.map( ( { label, value }, index ) => (
				<div className="ai-ui-renderer__key-value-list-row" key={ `${ label }-${ index }` }>
					<dt>{ label }</dt>
					<dd>{ value }</dd>
				</div>
			) ) }
		</dl>
	);
}
