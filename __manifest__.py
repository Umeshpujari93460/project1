# -*- coding: utf-8 -*-
{
    'name': "HR Xploria",

    'summary': """
        HR Module customised for XPLORIA""",

    'description': """
        Long description of module's purpose
    """,

    'author': "Xploria",
    'website': "https://www.xploria.in",

    # Categories can be used to filter modules in modules listing
    # Check https://github.com/odoo/odoo/blob/14.0/odoo/addons/base/data/ir_module_category_data.xml
    # for the full list
    'category': 'Uncategorized',
    'version': '0.1',

    # any module necessary for this one to work correctly
    'depends': ['base','auth_signup','base_import'], #, 'hr', 'hr_maintenance'

    # always loaded
    'data': [
        'data/data.xml',
        'security/security.xml',
        'security/multi_company_rule.xml',
        'security/ir.model.access.csv',
        'views/views.xml',
        'views/templates.xml',
        'views/assets.xml',
        'views/ir_crons.xml',
        'views/menus.xml',
        'views/web.xml',
        'views/report_templates.xml',
    ],

    'css': ['static/src/css/*.css'],
    'installable': True,
    'auto_install': False,
    'application': True,
}
