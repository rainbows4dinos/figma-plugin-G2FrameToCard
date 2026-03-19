// This runs in the Figma plugin sandbox
figma.showUI(__html__, { width: 300, height: 180 });

// Variable names from your specs
const VARIABLE_NAMES = {
  fillColor: 'color/component/surface-bg-card',
  strokeColor: 'color/border/border-light',
  strokeWeight: 'units/border-size/border-05',
  cornerRadius: 'units/border-radius/radius-md',
  paddingHorizontal: 'units/padding/p-6',
  paddingVertical: 'units/padding/p-6',
  spacing: 'units/padding/p-6'
};

const EFFECT_STYLE_NAME = 'elevation-1';
const EFFECT_STYLE_KEY = 'bfde4226ba2fe050360fd8f7f7c0d0bc239f26b3';

async function applyCardStyles() {
  // With dynamic-page access, selection is still synchronous
  const selection = figma.currentPage.selection;

  console.log('Selection count:', selection.length);
  console.log('Selected nodes:', selection.map(n => `${n.name} (${n.type})`));

  if (selection.length === 0) {
    figma.ui.postMessage({ type: 'error', message: 'Please select at least one frame' });
    return;
  }

  // Try to get all variables from team library
  const teamLibrary = figma.teamLibrary;
  const allComponentKeys = await teamLibrary.getAvailableLibraryVariableCollectionsAsync();
  
  console.log('Available library collections:', allComponentKeys.length);
  
  let allVariables = [];
  
  // Get local variables
  const localVariables = await figma.variables.getLocalVariablesAsync();
  allVariables = [...localVariables];
  console.log('Local variables found:', localVariables.length);
  
  // Try to get variables from team libraries
  for (const collectionKey of allComponentKeys) {
    try {
      const variables = await figma.teamLibrary.getVariablesInLibraryCollectionAsync(collectionKey.key);
      console.log(`Variables in collection ${collectionKey.name}:`, variables.length);
      allVariables = allVariables.concat(variables);
    } catch (e) {
      console.log(`Could not access collection ${collectionKey.name}:`, e);
    }
  }
  
  // DEBUG: Log all variable names to console
  console.log('All available variables:');
  allVariables.forEach(v => console.log(`  - ${v.name}`));
  console.log(`Total variables found: ${allVariables.length}`);
  
  // Find the variables by name
  const variables = {
    fillColor: allVariables.find(v => v.name === VARIABLE_NAMES.fillColor),
    strokeColor: allVariables.find(v => v.name === VARIABLE_NAMES.strokeColor),
    strokeWeight: allVariables.find(v => v.name === VARIABLE_NAMES.strokeWeight),
    cornerRadius: allVariables.find(v => v.name === VARIABLE_NAMES.cornerRadius),
    paddingHorizontal: allVariables.find(v => v.name === VARIABLE_NAMES.paddingHorizontal),
    paddingVertical: allVariables.find(v => v.name === VARIABLE_NAMES.paddingVertical),
    spacing: allVariables.find(v => v.name === VARIABLE_NAMES.spacing)
  };

  console.log('Found variables:');
  Object.entries(variables).forEach(([key, v]) => {
    console.log(`  ${key}: ${v ? 'FOUND' : 'NOT FOUND'}`);
    if (v) console.log(`    id: ${v.id}, key: ${v.key}`);
  });

  // Import library variables if needed
  for (const [key, variable] of Object.entries(variables)) {
    if (variable && variable.key) {
      try {
        const imported = await figma.variables.importVariableByKeyAsync(variable.key);
        variables[key] = imported;
        console.log(`Imported ${key}:`, imported.id);
      } catch (e) {
        console.log(`Could not import ${key}:`, e);
      }
    }
  }

  // Find effect style - check both local and library styles
  let elevationStyle = null;
  
  // Check local effect styles
  const localEffectStyles = await figma.getLocalEffectStylesAsync();
  console.log('Local effect styles:', localEffectStyles.map(s => s.name));
  elevationStyle = localEffectStyles.find(s => s.name === EFFECT_STYLE_NAME || s.name === 'Elevation/elevation-1');
  
  // If not found locally, import from library using key
  if (!elevationStyle && EFFECT_STYLE_KEY) {
    try {
      elevationStyle = await figma.importStyleByKeyAsync(EFFECT_STYLE_KEY);
      console.log('Imported effect style from library:', elevationStyle.name);
    } catch (e) {
      console.log('Could not import effect style:', e);
    }
  }
  
  console.log('Effect style found:', elevationStyle ? elevationStyle.name : 'NO');

  // Check for missing variables
  const missingVars = Object.entries(variables)
    .filter(([_, v]) => !v)
    .map(([key, _]) => VARIABLE_NAMES[key]);

  if (missingVars.length > 0) {
    figma.ui.postMessage({ 
      type: 'error', 
      message: `Missing variables: ${missingVars.join(', ')}` 
    });
    return;
  }

  if (!elevationStyle) {
    figma.ui.postMessage({ 
      type: 'warning', 
      message: `Effect style '${EFFECT_STYLE_NAME}' not found. Other styles will be applied.` 
    });
  }

  let appliedCount = 0;

  for (const node of selection) {
    console.log(`Processing node: ${node.name}, type: ${node.type}`);
    
    if (node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'INSTANCE') {
      try {
        // Apply fill color variable
        if (variables.fillColor) {
          console.log('Applying fill color...');
          node.fills = [{
            type: 'SOLID',
            color: { r: 1, g: 1, b: 1 }, // Default color
            boundVariables: {
              color: { type: 'VARIABLE_ALIAS', id: variables.fillColor.id }
            }
          }];
        }

        // Apply stroke color variable
        if (variables.strokeColor) {
          console.log('Applying stroke color...');
          node.strokes = [{
            type: 'SOLID',
            color: { r: 0, g: 0, b: 0 }, // Default color
            boundVariables: {
              color: { type: 'VARIABLE_ALIAS', id: variables.strokeColor.id }
            }
          }];
        }

        // Apply stroke weight variable
        if (variables.strokeWeight) {
          console.log('Applying stroke weight...');
          node.setBoundVariable('strokeWeight', variables.strokeWeight);
        }

        // Set stroke position to inside
        console.log('Setting stroke align...');
        node.strokeAlign = 'INSIDE';

        // Apply corner radius variable
        if (variables.cornerRadius) {
          console.log('Applying corner radius...');
          node.setBoundVariable('topLeftRadius', variables.cornerRadius);
          node.setBoundVariable('topRightRadius', variables.cornerRadius);
          node.setBoundVariable('bottomLeftRadius', variables.cornerRadius);
          node.setBoundVariable('bottomRightRadius', variables.cornerRadius);
        }

        // Apply effect style
        if (elevationStyle) {
          console.log('Applying effect style...');
          await node.setEffectStyleIdAsync(elevationStyle.id);
        }

        // Apply auto layout
        console.log('Applying auto layout...');
        node.layoutMode = 'VERTICAL';
        node.primaryAxisAlignItems = 'MIN'; // Top
        node.counterAxisAlignItems = 'MIN'; // Left

        // Apply padding variables
        if (variables.paddingHorizontal) {
          console.log('Applying horizontal padding...');
          node.setBoundVariable('paddingLeft', variables.paddingHorizontal);
          node.setBoundVariable('paddingRight', variables.paddingHorizontal);
        }
        
        if (variables.paddingVertical) {
          console.log('Applying vertical padding...');
          node.setBoundVariable('paddingTop', variables.paddingVertical);
          node.setBoundVariable('paddingBottom', variables.paddingVertical);
        }

        // Apply spacing variable
        if (variables.spacing) {
          console.log('Applying spacing...');
          node.setBoundVariable('itemSpacing', variables.spacing);
        }

        console.log('Successfully applied styles to:', node.name);
        appliedCount++;
      } catch (error) {
        console.error('Error applying styles to node:', node.name, error);
      }
    }
  }

  if (appliedCount > 0) {
    figma.ui.postMessage({ 
      type: 'success', 
      message: `Card styles applied to ${appliedCount} frame(s)!` 
    });
  } else {
    figma.ui.postMessage({ 
      type: 'error', 
      message: 'No frames selected. Please select frames to apply card styles.' 
    });
  }
}

figma.ui.onmessage = msg => {
  if (msg.type === 'apply-card-styles') {
    applyCardStyles();
  } else if (msg.type === 'close') {
    figma.closePlugin();
  }
};