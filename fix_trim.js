const fs = require('fs');

function fixTrim(filepath) {
    let content = fs.readFileSync(filepath, 'utf8');
    
    const regex = /setDebounced\(\{\s+customerName: customerName\.trim\(\),\s+digiCode: digiCode\.trim\(\),\s+\}\);/g;
    content = content.replace(regex, 'setDebounced({ keyword: keyword.trim() });');
    
    const regex2 = /\}, 400\);\n    return \(\) => clearTimeout\(t\);\n  \}, \[customerName, digiCode\]\);/g;
    content = content.replace(regex2, '}, 400);\n    return () => clearTimeout(t);\n  }, [keyword]);');

    fs.writeFileSync(filepath, content);
}

const files = [
    'app/dashboard/invoices/page.tsx',
    'app/dashboard/invoices/unpaid/page.tsx',
    'app/dashboard/invoices/paid/page.tsx',
    'app/dashboard/invoices/adjusted/page.tsx'
];

files.forEach(fixTrim);
console.log('Fixed trim issues');
