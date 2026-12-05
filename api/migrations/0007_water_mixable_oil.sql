-- "oil" used to mean water-mixable oil, the only oil the app offered. It now means traditional
-- oil paint, and water-mixable oil has its own value.
UPDATE user_settings SET medium = 'water-mixable-oil' WHERE medium = 'oil';
