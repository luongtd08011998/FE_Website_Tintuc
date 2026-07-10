const fs = require('fs');

function updateSearch(filepath) {
    let content = fs.readFileSync(filepath, 'utf8');

    // Replace states
    content = content.replace(
        '  const [customerName, setCustomerName] = useState("");\n  const [digiCode, setDigiCode] = useState("");\n  const [debounced, setDebounced] = useState({\n    customerName: "",\n    digiCode: "",\n  });',
        '  const [keyword, setKeyword] = useState("");\n  const [debounced, setDebounced] = useState({\n    keyword: "",\n  });'
    );
    
    // Replace debounce useEffect
    content = content.replace(
        '  useEffect(() => {\n    const handler = setTimeout(() => {\n      setDebounced({\n        customerName,\n        digiCode,\n      });\n    }, 500);\n    return () => clearTimeout(handler);\n  }, [customerName, digiCode]);',
        '  useEffect(() => {\n    const handler = setTimeout(() => {\n      setDebounced({\n        keyword,\n      });\n    }, 500);\n    return () => clearTimeout(handler);\n  }, [keyword]);'
    );
    
    // Replace useEffect dependencies
    content = content.replace(/debounced\.customerName, debounced\.digiCode/g, 'debounced.keyword');
    
    // Replace fetcher params
    content = content.replace(
        '    if (debounced.customerName) params.customerName = debounced.customerName;\n    if (debounced.digiCode) params.digiCode = debounced.digiCode;',
        '    if (debounced.keyword) params.digiCode = debounced.keyword; // backend extracts keyword from digiCode'
    );
    
    content = content.replace(
        '      if (debounced.customerName) params.customerName = debounced.customerName;\n      if (debounced.digiCode) params.digiCode = debounced.digiCode;',
        '      if (debounced.keyword) params.digiCode = debounced.keyword;'
    );
    
    // Replace UI TextFields
    const textFieldsRegex = /<TextField\s+size="small"\s+placeholder="Tìm theo Mã KH\.\.\."\s+value=\{digiCode\}\s+onChange=\{\(e\) => setDigiCode\(e\.target\.value\)\}\s+InputProps=\{\{\s+startAdornment: \(\s+<InputAdornment position="start">\s+<SearchIcon fontSize="small" \/>\s+<\/InputAdornment>\s+\),\s+\}\}\s+sx=\{\{ width: 180 \}\}\s+\/>\s+<TextField\s+size="small"\s+placeholder="Tìm theo Tên KH\.\.\."\s+value=\{customerName\}\s+onChange=\{\(e\) => setCustomerName\(e\.target\.value\)\}\s+InputProps=\{\{\s+startAdornment: \(\s+<InputAdornment position="start">\s+<SearchIcon fontSize="small" \/>\s+<\/InputAdornment>\s+\),\s+\}\}\s+sx=\{\{ width: 220 \}\}\s+\/>/g;
    
    const singleTextField = `<TextField
            size="small"
            placeholder="Tìm theo Mã / Tên KH..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
            sx={{ width: 250 }}
          />`;
          
    content = content.replace(textFieldsRegex, singleTextField);

    fs.writeFileSync(filepath, content);
}

const files = [
    'app/dashboard/invoices/page.tsx',
    'app/dashboard/invoices/unpaid/page.tsx',
    'app/dashboard/invoices/paid/page.tsx',
    'app/dashboard/invoices/adjusted/page.tsx'
];

files.forEach(updateSearch);
console.log('Frontend search updated');
