module.exports = ( { styles, scripts } ) => `
	<!doctype html>
	<html>
		<head>
			<meta charset="utf-8">
			<title>Help Center</title>
			<meta name="viewport" content="width=device-width,initial-scale=1">
			<meta name="robots" content="noindex">
			${ styles }
		</head>
		<body>
			<div id="help-center-app"></div>
			${ scripts }
		</body>
	</html>
`;
