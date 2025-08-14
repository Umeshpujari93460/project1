# -*- coding: utf-8 -*-

import base64
from odoo import api, fields, models, _, tools
# from odoo.http import request
import re
from random import randrange
import io
from ast import literal_eval
from PIL import Image
from odoo.modules import get_resource_path

DEFAULT_DATE_FORMAT = '%m/%d/%Y'


class res_company_inherited(models.Model):
    _inherit = 'res.company'
    _order = 'create_date'
    
    alias_name = fields.Char("Alias Name")
    pan_number = fields.Char("PAN Number")
    gst_number = fields.Char("GST Number")
    internal_notes = fields.Char("Internal Notes")
    company_logo_name = fields.Char('Company Logo Name')
    company_logo = fields.Binary('Company Logo')
    date_format = fields.Char(string='Date Format', required=True, default=DEFAULT_DATE_FORMAT)

    ifsc_code = fields.Char("IFSC Code")
    bank_name = fields.Char("Bank Name", index=True)
    branch_name = fields.Char("Bank Branch Name")
    branch_address = fields.Char("Bank Branch Address")
    branch_state = fields.Char("Bank Branch State")
    branch_country = fields.Char("Bank Branch Country")
    branch_city = fields.Char("Bank Branch City")
    branch_zipcode = fields.Char("Bank Branch Zipcode")
    bank_account_number = fields.Char("Bank Account Number")
    name_as_per_bank_records = fields.Char("Name of Account Holder as per Bank Records")
    is_data_duplicated = fields.Boolean("Is Data Duplicated?", default=False)

    report_header_logo = fields.Binary('Report Header Logo')
    report_header_logo_name = fields.Char('Report Header Logo Name')
    report_header_color = fields.Char('Primary Color', default="#000000")

    _sql_constraints = [('alias_name_uniq', 'unique (alias_name)', 'The company alias name must be unique !')]

    @api.model
    def get_user_company_logo(self):
        # user = request.env.user
        user_company_id = self.env.user.company_id.id
        
        logo_web=False
        if user_company_id:
            company_obj = self.env['res.company'].search_read([('id', '=', user_company_id)])
            if company_obj and company_obj[0] and company_obj[0]['company_logo']:
                logo_web = company_obj[0]['company_logo'].decode()
        return logo_web
    
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids = self.ids
        # cr = self.env.cr
        # context = self.env.context
        result = super(res_company_inherited, self).read(fields=fields, load=load)
        for res in result:
            if 'favicon' in res and res['favicon']:
                res['favicon'] = res['favicon'].decode()
            # if 'id' in res and res['id']:
            #     res['favicon_file_size'] = self.env['ir.attachment'].sudo().search_read([('res_model','=','res.company'),('res_id','=',int(res['id'])),('res_field','=','favicon')],['file_size'])
            #     res['favicon_file_size'] = res['favicon_file_size'][0]['file_size'] if res['favicon_file_size'] and res['favicon_file_size'][0] else ''
        return result
    
    def _get_default_favicon(self, original=False):
        img_path = get_resource_path('web', 'static/src/img/favicon.ico')
        with tools.file_open(img_path, 'rb') as f:
            if original:
                return base64.b64encode(f.read())
            # Modify the source image to add a colored bar on the bottom
            # This could seem overkill to modify the pixels 1 by 1, but
            # Pillow doesn't provide an easy way to do it, and this 
            # is acceptable for a 16x16 image.
            color = (randrange(32, 224, 24), randrange(32, 224, 24), randrange(32, 224, 24))
            original = Image.open(f)
            new_image = Image.new('RGBA', original.size)
            height = original.size[1]
            width = original.size[0]
            bar_size = 1
            for y in range(height):
                for x in range(width):
                    pixel = original.getpixel((x, y))
                    if height - bar_size <= y + 1 <= height:
                        new_image.putpixel((x, y), (color[0], color[1], color[2], 255))
                    else:
                        new_image.putpixel((x, y), (pixel[0], pixel[1], pixel[2], pixel[3]))
            stream = io.BytesIO()
            new_image.save(stream, format="ICO")
            return base64.b64encode(stream.getvalue())
    
    # @api.model
    # def get_document_file_data(self,data):
    #     cr = self.env.cr
    #     uid = self.env.user.id
    #     attachment_data = self.env['ir.attachment'].search_read([('res_model','=','res.company'),('res_id','=',int(data['doc_id'])),('res_field','=',data['doc_name'])],['raw'])
    #     if attachment_data and len(attachment_data):
    #         attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
    #         return {'attachment_data':attachment_data}
    #     return {'attachment_data':False}
    
    @api.model
    def create(self, vals):
        cr = self._cr
        if not vals.get('favicon'):
            vals['favicon'] = self._get_default_favicon()
        cr.execute(""" SELECT view_id FROM report_layout WHERE name = 'Light'; """)
        report_view_id = cr.fetchone()
        if report_view_id:
            report_view_id = report_view_id[0]
        vals['external_report_layout_id'] = report_view_id
        res = super(res_company_inherited, self).create(vals)
        seq_vals = {
            'name': 'Employee Profile Sequence for %s' % (res.name),
            'code': '%s-%s' % (res.name, res.alias_name),
            'implementation': 'standard',
            'prefix': '{0}'.format(res.alias_name),
            'padding': 4,
            # 'use_date_range': True,
            'company_id': res.id}
        seq = self.env['ir.sequence'].create(seq_vals)
        # base = datetime.datetime.today()
        # sequence resets every year for next 5 year
        # for x in range(0, 5):
        #       date_from = date((base + relativedelta(years=x)).year, 1, 1)
        #       date_to = date((base + relativedelta(years=x)).year, 12, 31)
        #       self.env["ir.sequence.date_range"].sudo().create(
        #             {"date_from": date_from, "date_to": date_to, "sequence_id": seq.id}
        #         )
        res.partner_id.ifsc_code = res.ifsc_code
        res.partner_id.bank_name = res.bank_name
        res.partner_id.branch_name = res.branch_name
        res.partner_id.branch_address = res.branch_address
        stateObj = self.env['res.country.state'].sudo().search([('name', '=ilike', res.branch_state)])
        if stateObj:
            res.partner_id.branch_state = stateObj.id
        countryObj = self.env['res.country'].sudo().search([('name', '=ilike', res.branch_country)])
        if countryObj:
            res.partner_id.branch_country = countryObj.id
        res.partner_id.branch_city = res.branch_city
        res.partner_id.branch_zipcode = res.branch_zipcode
        res.partner_id.bank_account_number = res.bank_account_number
        res.partner_id.name_as_per_bank_records = res.name_as_per_bank_records
        res.partner_id.gst_number = res.gst_number
        res.partner_id.pan_number = res.pan_number
        return res

    def write(self, vals):
        # cr = self.env.cr
        res = super(res_company_inherited, self).write(vals)
        for record in self:
            record_id = record.id
            compObj = self.env['res.company'].browse(record_id)
            seqObj = self.env['ir.sequence'].search([('company_id', '=', int(record_id)), ('name', '=', 'Employee Profile Sequence for '+compObj.name)], limit=1)
            if seqObj:
                seqObj.write({'code': '%s-%s' % (compObj.name, compObj.alias_name), 'prefix': '{0}'.format(compObj.alias_name),})
            record.partner_id.ifsc_code = record.ifsc_code
            record.partner_id.bank_name = record.bank_name
            record.partner_id.branch_name = record.branch_name
            record.partner_id.branch_address = record.branch_address
            stateObj = self.env['res.country.state'].sudo().search([('name', '=ilike', record.branch_state)])
            if stateObj:
                record.partner_id.branch_state = stateObj.id
            countryObj = self.env['res.country'].sudo().search([('name', '=ilike', record.branch_country)])
            if countryObj:
                record.partner_id.branch_country = countryObj.id
            record.partner_id.branch_city = record.branch_city
            record.partner_id.branch_zipcode = record.branch_zipcode
            record.partner_id.bank_account_number = record.bank_account_number
            record.partner_id.name_as_per_bank_records = record.name_as_per_bank_records
            record.partner_id.gst_number = record.gst_number
            record.partner_id.pan_number = record.pan_number
        return res
    
    @api.model
    def get_company_data(self, data=None):
        if not data:
            data = {}
        query = """SELECT DISTINCT ON (1) rc.name as name, COALESCE(rc.alias_name, '') as alias_name, 
            COALESCE(rp.website, '') as website, rc.id as company_id
            FROM res_company rc
            JOIN res_partner rp ON rp.id = rc.partner_id 
             WHERE 1=1 %(where)s """
        queryCondition = ''
        search_data = self.env['res.company']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause,'rc')
            where_clause = "and "+where_clause if where_clause else where_clause
            query = query % {'where': prefix_term('', where_clause)}
            query = query % tuple(where_clause_params)
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) > 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'name' in filter_dict:
                    queryCondition += ''' and rc.name::text ilike '%s' ''' % ('%'+filter_dict['name']+'%')
                if 'alias_name' in filter_dict:
                    queryCondition += ''' and rc.alias_name::text ilike '%s' ''' % ('%'+filter_dict['alias_name']+'%')
                if 'website' in filter_dict:
                    queryCondition += ''' and rp.website::text ilike '%s' ''' % ('%'+filter_dict['mobile']+'%')
                if 'phone' in filter_dict:
                    queryCondition += ''' and contact_data.phone::text ilike '%s' ''' % ('%'+filter_dict['phone']+'%')
                if 'email' in filter_dict:
                    queryCondition += ''' and contact_data.email::text ilike '%s' ''' % ('%'+filter_dict['email']+'%')    
                if 'contact_name' in filter_dict:
                    queryCondition += ''' and contact_data.name::text ilike '%s' ''' % ('%'+filter_dict['contact_name']+'%')    
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    if filter_dict['global_search_value'][0] == '{':
                        global_search = literal_eval(filter_dict['global_search_value'])
                        queryCondition += ''' and (rc.name::text ilike '%s'
                                    OR rc.alias_name::text ilike '%s'
                                    OR contact_data.phone::text ilike '%s'
                                    OR rp.website::text ilike '%s'
                                    OR contact_data.email::text ilike '%s'
                                    OR contact_data.name::text ilike '%s')   
                          ''' % ('%'+global_search['global_search_value']+'%', '%'+global_search['global_search_value']+'%', '%'+global_search['global_search_value']+'%', '%'+global_search['global_search_value']+'%', '%'+global_search['global_search_value']+'%', '%'+global_search['global_search_value']+'%')
                    else:
                        queryCondition += ''' and (rc.name::text ilike '%s'
                                    OR rc.alias_name::text ilike '%s'
                                    OR rp.website::text ilike '%s'
                                    OR contact_data.phone::text ilike '%s'
                                    OR contact_data.email::text ilike '%s'
                                    OR contact_data.name::text ilike '%s')   
                          ''' % ('%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%')
            elif re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) == 1:
                filter_dict = literal_eval(search_dict)
                if filter_dict.get('global_search_value'):
                    if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                        if filter_dict['global_search_value'][0] != '{':
                            queryCondition += ''' and (rc.name::text ilike '%s'
                                    OR rc.alias_name::text ilike '%s'
                                    OR rp.website::text ilike '%s'
                                    OR contact_data.phone::text ilike '%s'
                                    OR contact_data.email::text ilike '%s'
                                    OR contact_data.name::text ilike '%s')    
                               ''' % ('%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%')
                if 'name' in filter_dict:
                    queryCondition = ''' and rc.name::text ilike '%s' ''' % ('%'+filter_dict['name']+'%')
                elif 'alias_name' in filter_dict:
                    queryCondition = ''' and rc.alias_name ilike '%s' ''' % ('%'+filter_dict['alias_name']+'%')  
                elif 'phone' in filter_dict:
                    queryCondition = ''' and contact_data.phone ilike '%s' ''' % ('%'+filter_dict['phone']+'%')  
                elif 'website' in filter_dict:
                    queryCondition = ''' and rp.website::text ilike '%s' ''' % ('%'+filter_dict['mobile']+'%')   
                elif 'email' in filter_dict:
                    queryCondition = ''' and contact_data.email::text ilike '%s' ''' % ('%'+filter_dict['email']+'%')    
                elif 'contact_name' in filter_dict:
                    queryCondition = ''' and contact_data.name::text ilike '%s' ''' % ('%'+filter_dict['contact_name']+'%')    
                
            elif not re.match(r'({).*(})$', search_dict): 
                queryCondition = ''' and (rc.name::text ilike '%s'
                                    OR rc.alias_name::text ilike '%s'
                                    OR rp.website::text ilike '%s'
                                    OR contact_data.phone::text ilike '%s'
                                    OR contact_data.name::text ilike '%s'
                                    OR contact_data.email::text ilike '%s'
                                   )    
                          ''' % ('%'+data['search']+'%', '%'+data['search']+'%', '%'+data['search']+'%', '%'+data['search']+'%', '%'+data['search']+'%', '%'+data['search']+'%')
        else:
            queryCondition = ''
        if data and data['length'] == -1:
            queryOrder = '''ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        query_pre_data = 'SELECT * FROM ( '
        query_post_data = ' )T'
        data = self.execute_tree_view(query_pre_data, query, queryCondition, query_post_data, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'employee.verification.company.profile.form.view')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        return data  # EncryptObj.Encrypt(data)
    
    @api.model
    def execute_tree_view(self, query_pre_data, query, queryCondition, query_post_data, queryOrder):
        cr = self.env.cr
        # result = {}
        cr.execute('''select count(*) from (''' + query + queryCondition + ''')main''')
        count = cr.fetchone()
        cr.execute(query_pre_data+query+queryCondition+query_post_data+queryOrder)
        data = cr.fetchall()
        result = {
            'count': count and count[0],
            'data': data
            }
        return result
    
    @api.model
    def get_company_details(self, CompanyId=None):
        data = {}
        # label_list_data = []
        # cr = self._cr
        # user_company_id = self.env.user.company_id.id
        ip_data = CompanyId
        company_id = ip_data.get('company_id', False)
        data['company_employer_details'] = []
        data['company_sequence_details'] = []
        data['company_date_format'] = [{'id': '%m/%d/%Y', 'value': 'MM/DD/YYYY Eg. 12/31/2021'}, {'id': '%m/%Y/%d', 'value': 'MM/YYYY/DD Eg. 12/2021/31'},
                                       {'id': '%d/%m/%Y', 'value': 'DD/MM/YYYY Eg.31/12/2021'}, {'id': '%d/%Y/%m', 'value': 'DD/YYYY/MM Eg. 31/2021/12'},
                                       {'id': '%Y/%m/%d', 'value': 'YYYY/MM/DD Eg. 2021/12/31'}, {'id': '%Y/%d/%m', 'value': 'YYYY/DD/MM Eg. 2021/31/12'}]
        if company_id:
            company_obj = self.env['res.company'].search_read([('id', '=', company_id)])
            data['company_obj'] = company_obj[0]
            if data['company_obj']:
                data['company_sequence_details'] = self.env['ir.sequence'].search_read([('company_id', '=', int(data['company_obj']['id'])), ('name', '=ilike', 'Employee Profile Sequence for '+data['company_obj']['name'])], fields=['prefix', 'number_increment', 'number_next_actual', 'padding'], limit=1)
            if data['company_obj']['company_logo']:
                data['company_obj']['company_logo'] = data['company_obj']['company_logo'].decode()
            return data
        data['company_obj'] = []
        return data
    
    # @api.model
    # def delete_company_data(self,data):
    #     cr=self.env.cr
    #     if data['record_id']:
    #         record_id = int(data['record_id'])
    #         employer_ids = self.env['res.company.employer'].search([('company_id','=',record_id)])
    #         #logging.info('Delete Company ===========>')
    #         employee_obj = []
    #         if len(employer_ids) > 0:
    #             for employer_id in employer_ids:
    #                 initiated_employee_id = self.env['employee.profile'].search_count([('company_employer_id','=',employer_id.id)])
    #                 if initiated_employee_id:
    #                     employee_obj.append(initiated_employee_id)
    #
    #         # if employee is initiated returning false to prevent deleting company    
    #         if len(employee_obj) > 0:
    #             return False
    #         else:
    #             # Realted user,employer also deleted
    #             user_obj = self.env['res.users'].search([('company_id','=',record_id)])
    #             employer_obj = self.env['res.company.employer'].search([('company_id','=',record_id)])
    #             company_obj = self.env['res.company'].search([('id','=',record_id)])
    #             company_employee_tabs = self.env['res.company.employee.tabs.rel'].search([('company_id','=',record_id)])
    #             if len(company_obj)>0:
    #                 company_employee_tabs.unlink()
    #                 employer_obj.unlink()
    #                 user_obj.unlink()
    #                 company_obj.unlink()
    #                 return True
    #             return False

    @api.model
    def duplicate_company_data(self, datalist, company_id):
        for data in datalist:
            modelObjs = self.env[data['value']].sudo().search([('is_template', '=', True)])
            for modelObj in modelObjs:
                modelObj.copy({'company_id': int(company_id), 'is_template': False})
        self.env['res.company'].sudo().browse(int(company_id)).write({'is_data_duplicated': True})
        return True

    @api.model
    def save_company_data(self, data):
        # cr = self.env.cr
        is_duplicate_value_not_in_form = self.check_duplicate_value_company_form_(data)
        
        if 'status' in is_duplicate_value_not_in_form and is_duplicate_value_not_in_form['status']:
            if data['record_id']:
                record_id = int(data['record_id'])
                compObj = self.env['res.company'].browse(record_id)
                compObj.write(data['company_data'])
                if 'sequence_configuration_data' in data and data['sequence_configuration_data']:
                    seqObj = self.env['ir.sequence'].search([('company_id', '=', int(record_id)), ('name', '=ilike', 'Employee Profile Sequence for '+compObj.name)], limit=1)
                    if seqObj:
                        seqObj.write(data['sequence_configuration_data'])
            else:
                record_id = self.env['res.company'].create(data['company_data']).id
                data['record_id'] = record_id
            return {'status': True, 'message': ['Saved Successfully'], 'data': data}
        else:
            return is_duplicate_value_not_in_form

    @api.model
    def check_duplicate_value_company_form_(self, data):
        cr = self.env.cr
        result = {}
        error_message = []
        check_for_duplicates = [('name', 'Company Name'), ('alias_name', 'Company Alias Name'), ('pan_number', 'Pan Number'), ('gst_number', 'GST Number')]
        for check_for_duplicate in check_for_duplicates:
            if '{0}'.format(check_for_duplicate[0]) in data['company_data'] and data['company_data'][check_for_duplicate[0]]:
                if '{0}'.format(check_for_duplicate[0]) in ['name', 'alias_name']:
                    query = """ SELECT id FROM res_company WHERE  ( LOWER(TRIM(name)) LIKE '{0}' or LOWER(TRIM(alias_name)) """
                else:
                    query = """ SELECT id FROM res_company WHERE ( LOWER(TRIM ({0}))""".format(check_for_duplicate[0])
                if data['record_id']:
                    condition = '  and id != {1}'
                    query = query+""" LIKE LOWER('{0}') ) """+condition
                    cr.execute(query.format(data['company_data'][check_for_duplicate[0]], data['record_id']))
                else:
                    query = query+""" LIKE LOWER('{0}') )"""
                    cr.execute(query.format(data['company_data'][check_for_duplicate[0]]))
                exisiting_duplicate_value = cr.fetchone()
                if exisiting_duplicate_value:
                    error_message.append(" {0} already exist".format(check_for_duplicate[1]))
                    
        if len(error_message) > 0:
            result.update({'status': False, 'message': error_message})
            return result
        else:
            result.update({'status': True})
            return result
