# -*- coding: utf-8 -*-
import json
import logging
import re
from urllib import request

import odoo
from odoo import osv, SUPERUSER_ID
from odoo import api, fields, models, _, tools
from ast import literal_eval





class res_clients(models.Model):
    _name = 'res.clients'
    _description = 'Clients'
    _rec_name = 'name'

    name = fields.Char(string="Name", required=True)
    alias_name = fields.Char(string='Alias Name')
    is_active = fields.Boolean(string="Active", default=True)
    company_id = fields.Many2one('res.company', string='Company', default=lambda self: self.env.company, required=True)
    website = fields.Char(string="Website")
    linkedin_url = fields.Char(string='LinkedIn')
    industry_id = fields.Many2one('hr.industry', string='Industry')
    payment_term_days = fields.Integer(string="Payment Term Days")
    notes = fields.Text(string='Notes')

    @api.model
    def get_clients_data(self, data):
        logging.info('data %s',data)
        params = json.loads(data.get('search', '{}'))
        start = data.get('start', 0)
        length = data.get('length', 10)
        order = data.get('order', 'rp.name asc')
        query_condition=''
        search_data = json.loads(data.get('search'))
        searchData=data.get('table_search')
        where_added=False
        cr=self._cr



        query='''SELECT 
            rp.name,
            rp.is_active,
            c.name as company_id,
            i.name as industry_id,
            rp.payment_term_days
            FROM res_clients rp
            LEFT JOIN res_company c ON rp.company_id = c.id
            LEFT JOIN hr_industry i ON rp.industry_id = i.id
            WHERE 1=1
            '''



        status_filters = search_data.get('status_filter', [])
        logging.info("status_fil %s",status_filters)


        if isinstance(status_filters, list):
            pass


        if 'search' in data:
            search_dict = data['search']
            logging.info('search_dict %s',search_dict)
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                query_condition=''
                filter_dict = literal_eval(search_dict)
                if 'table_search' in filter_dict and filter_dict['table_search']:
                    table_search = filter_dict['table_search']
                    query_condition += """
                                AND (
                                    CONCAT_WS(' ', rp.name::text) ILIKE '%s'
                                )
                            """ % ('%' + table_search + '%')
                for status in status_filters:
                    if status == 'Active':
                        condition = "rp.is_active = True"
                    elif status == 'InActive':
                        condition = "rp.is_active = False"
                    else:
                        continue

                    if not where_added:
                        query_condition += f" AND {condition}"
                        where_added = True
                    else:
                        query_condition += f" AND {condition}"




        logging.info(query + query_condition)
        data = self.execute_tree_view(query, query_condition)
        logging.info('returningdata %s',data)

        return data


    @api.model
    def execute_tree_view(self, query, queryCondition):
        """
        """
        cr = self.env.cr
        # result = {}
        cr.execute('''select count(*) from (''' + query + queryCondition + ''')main''')
        count = cr.fetchone()
        cr.execute(query + queryCondition)
        data = cr.fetchall()
        logging.info('count%s , count[0]%s',count,count[0])
        result = {'count': count and count[0],
                  'data': data
                  }
        return result






